//! One connection, from hello to close.
//!
//! The handshake is the whole access control. Loopback is not a permission boundary — any process
//! running as this user can connect to 127.0.0.1 — so the first frame must be a `hello` carrying the
//! per-launch token, compared in constant time, and a failed connection is answered once and closed.
//!
//! The refusal is courteous and then final: a `HelloReply { ok: false }` before the socket closes,
//! and a client must treat a bare close as the same outcome. It carries both version fields
//! deliberately — a stale token and a skewed build are the two most likely failures on a developer's
//! machine, the constant-time compare leaks nothing about the secret, and a caller that can already
//! reach loopback learns nothing it could not read off the installed binary.
//!
//! Nothing is sent to a peer that has not presented the token: the world's announcements carry raw
//! log lines, so the connection joins the world only as its hello is accepted ([`World::admit`]).
//!
//! Two threads, one outbox: the reader parses and dispatches, the writer drains the connection's
//! queue. Replies and connection-wide announcements share that queue, so a client observes one
//! ordered stream and the engine never reasons about two writers.

use std::net::TcpStream;
use std::sync::mpsc::{channel, Receiver, Sender};
use std::thread;

use protocol::generated::{
    ClientMessage, EngineMessage, Hello, HelloReply, HelloReplyKind, PROTOCOL_VERSION,
};
use protocol::token::tokens_match;
use protocol::transport::{Transport, TransportError};

use crate::ops::{self, Outcome, Session, Unreadable};
use crate::spawn::DIAGNOSTIC_PREFIX;
use crate::wire::{self, Outbound, Outgoing};
use crate::world::{ListenerId, World};

/// The engine binary's own version, reported at hello. Informational only — `protocolVersion` is the
/// compatibility check.
const ENGINE_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Everything a connection thread needs: the world it serves and the secret it checks against.
pub struct Server {
    world: World,
    /// The expected token. Never logged, never sent, and never compared with `==` —
    /// [`tokens_match`] exists because a byte-at-a-time compare over loopback is a timing oracle.
    token: String,
}

impl Server {
    /// Build the server. Takes the token by value so there is exactly one copy of it in the
    /// process.
    #[must_use]
    pub fn new(world: World, token: String) -> Self {
        Self { world, token }
    }

    /// Serve one accepted connection until it ends. Runs on its own thread; never panics out.
    pub fn serve(&self, stream: TcpStream) {
        let (mut incoming, outgoing) = match wire::split(stream) {
            Ok(halves) => halves,
            Err(e) => {
                eprintln!("{DIAGNOSTIC_PREFIX} a connection could not be set up: {e}");
                return;
            }
        };

        let (outbox, inbox) = channel();
        let writer = thread::Builder::new()
            .name("engined-write".to_owned())
            .spawn(move || pump(outgoing, &inbox));
        let Ok(writer) = writer else {
            eprintln!("{DIAGNOSTIC_PREFIX} a connection could not start its writer thread");
            return;
        };

        let ending = match self.handshake(&mut incoming, &outbox) {
            Ok(Some(listener)) => {
                let ending = self.converse(listener, &mut incoming, &outbox);
                self.world.leave(listener);
                ending
            }
            Ok(None) => None,
            Err(why) => Some(why),
        };
        if let Some(why) = ending {
            eprintln!("{DIAGNOSTIC_PREFIX} connection closed: {why}");
        }

        // Tear-down in this order, and the order is the point: the world has let go of its copy of
        // the outbox, so dropping this one ends the writer's queue, and joining it waits for
        // everything already queued to reach the wire — which is what makes the courtesy refusal a
        // real promise rather than a race against `close()`. The join is bounded by `wire::WRITE_TIMEOUT`.
        drop(outbox);
        if writer.join().is_err() {
            eprintln!("{DIAGNOSTIC_PREFIX} a connection's writer thread ended badly");
        }
    }

    /// The conversation after the hello. Returns a diagnostic when the connection ended for a
    /// reason worth naming, or [`None`] when the peer simply went away.
    fn converse(
        &self,
        listener: ListenerId,
        incoming: &mut wire::Incoming,
        outbox: &Sender<Outbound>,
    ) -> Option<String> {
        // The session is the membership's receipt: everything a connection owns that outlives one
        // request is keyed by this id inside the world, so a connection that dies takes them with
        // it through `leave` and nothing has to be reconciled.
        let mut session = Session::new(listener);
        loop {
            let raw = match incoming.recv() {
                Ok(Some(raw)) => raw,
                // The peer finished. Not an event worth a diagnostic: a renderer closing a window
                // ends here.
                Ok(None) => return None,
                // Malformed is fatal to the connection: a frame that is not a message means the two
                // sides no longer agree about where messages begin, so nothing after it is
                // trustworthy either.
                Err(e) => return Some(format!("{e}")),
            };

            // Decoded from a borrow: the frame is still needed whole when it is not a message.
            let outcome = match <ClientMessage as serde::Deserialize>::deserialize(&raw) {
                Ok(message) => session.dispatch(&self.world, message),
                Err(_) => match ops::classify(&raw) {
                    Unreadable::Uncorrelatable => {
                        return Some(
                            "a frame carried no request this engine could answer or name"
                                .to_owned(),
                        )
                    }
                    what => match ops::refuse(&what) {
                        Some(refusal) => Outcome::Send(vec![refusal]),
                        None => return Some("a frame could not be refused".to_owned()),
                    },
                },
            };

            match outcome {
                Outcome::Send(messages) => {
                    for message in messages {
                        if outbox.send(Outbound::Message(Box::new(message))).is_err() {
                            return Some("the connection's writer is gone".to_owned());
                        }
                    }
                }
                Outcome::Close(why) => return Some(why),
            }
        }
    }

    /// Run the handshake. `Ok(Some(_))` means the connection has joined the world and may proceed,
    /// `Ok(None)` that the peer left before or during it, `Err` that it was refused for a
    /// reason worth logging.
    fn handshake(
        &self,
        incoming: &mut wire::Incoming,
        outbox: &Sender<Outbound>,
    ) -> Result<Option<ListenerId>, String> {
        let raw = match incoming.recv() {
            Ok(Some(raw)) => raw,
            Ok(None) => return Ok(None),
            Err(e) => return Err(format!("no hello arrived: {e}")),
        };

        // Every first-frame failure is answered the same way: one `HelloReply { ok: false }`, then
        // the socket closes. A first frame that is a perfectly good `echo` is still a handshake
        // failure, because nothing may precede the hello.
        let refuse = |why: String| -> Result<Option<ListenerId>, String> {
            let _ignored = outbox.send(EngineMessage::HelloReply(hello_reply(false)).into());
            Err(why)
        };

        let Ok(hello) = serde_json::from_value::<Hello>(raw) else {
            return refuse("the first frame on the connection was not a hello".to_owned());
        };

        // Token first, then version: authenticate before diagnosing.
        if !tokens_match(&self.token, &hello.token) {
            return refuse("a connection presented the wrong token".to_owned());
        }
        if hello.protocol_version != PROTOCOL_VERSION {
            // Version skew is a build error, not a runtime state: both sides generate from one
            // committed artifact, so a mismatch means half a build shipped. There is no
            // compatibility mode, and inventing one would be inventing a second contract.
            return refuse(format!(
                "a client generated against protocol {} met an engine on protocol {PROTOCOL_VERSION}",
                hello.protocol_version
            ));
        }

        self.world
            .admit(outbox, EngineMessage::HelloReply(hello_reply(true)))
            .map(Some)
            .ok_or_else(|| "the connection's writer is gone".to_owned())
    }
}

/// Build the handshake answer. The two version fields are different claims: `engineVersion` says
/// which binary this is, `protocolVersion` says which contract it speaks, and only the second
/// decides anything.
fn hello_reply(ok: bool) -> HelloReply {
    HelloReply {
        kind: HelloReplyKind::Hello,
        ok,
        engine_version: ENGINE_VERSION.to_owned(),
        protocol_version: PROTOCOL_VERSION,
    }
}

/// Drain one connection's outbox onto its socket until the queue closes or the wire fails. A line
/// the world already encoded goes out as it is.
fn pump(mut outgoing: Outgoing, inbox: &Receiver<Outbound>) {
    for outbound in inbox {
        let sent = match outbound {
            Outbound::Message(message) => outgoing.send(&message),
            Outbound::Line(line) => outgoing.send_line(&line),
        };
        match sent {
            Ok(()) => {}
            // A write failure ends the writer, not the engine: the reader finds out when its own
            // socket fails, and the world drops this listener the next time it broadcasts.
            Err(TransportError::Io(_) | TransportError::Closed) => return,
            Err(e) => {
                eprintln!("{DIAGNOSTIC_PREFIX} a message could not be sent: {e}");
                return;
            }
        }
    }
}
