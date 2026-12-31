//! Your damage over time while you are charmed or feared.
//!
//! From `You lose control of yourself!` the game leaves your name off your own ticks: `a gnoll has
//! taken 30 damage by Odium.` in place of `from your Odium.` Such a tick is yours when your own tick
//! of that spell was on that mob a moment before. A stranger's ticks read the same at any time, so
//! nothing is credited while you are in control, nor for a spell a stranger had on that mob lately.
//! Counts: docs/community/agent/MEASURED.md, "Your ticks while you are not in control".

use crate::combat::aggregate::DamageEvent;
use crate::event::Event;
use crate::message_overlay::message_text_of;
use eqlog::names::id_key_ref;

/// Ticks come every 6 s and the game now and then skips one, so your last tick is at most two away.
const CHAIN_MS: i64 = 13_000;
/// How long a stranger's tick of a spell on a mob keeps that pair in doubt. Rows older go.
const STRANGER_MS: i64 = 120_000;

/// One spell on one mob name: when it last ticked as yours, and with no caster while you were in
/// control. 0 = never.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct DotSeen {
    target: String,
    spell: String,
    own_ts: i64,
    stranger_ts: i64,
}

#[derive(Debug, Clone, Default, serde::Serialize, serde::Deserialize)]
pub struct FearDots {
    not_in_control: bool,
    seen: Vec<DotSeen>,
}

impl FearDots {
    /// The two lines around a charm or a fear on you.
    pub fn read_line(&mut self, ev: &Event) {
        let raw = ev.raw();
        if !raw.contains(" control of yourself") {
            return;
        }
        match message_text_of(raw) {
            "You lose control of yourself!" => self.not_in_control = true,
            "You have control of yourself again." => self.not_in_control = false,
            _ => {}
        }
    }

    /// A tick the log calls yours. It also ends a loss of control whose end the log never printed.
    pub fn note_own(&mut self, ev: &DamageEvent) {
        if ev.dtype != "dot" || id_key_ref(ev.attacker) != "you" {
            return;
        }
        self.not_in_control = false;
        self.row(ev.ts, ev.target, &ev.skill).own_ts = ev.ts;
    }

    /// Is this tick with no caster yours?
    pub fn claims(&mut self, ts: i64, target: &str, spell: &str) -> bool {
        let in_control = !self.not_in_control;
        let row = self.row(ts, target, spell);
        if in_control {
            row.stranger_ts = ts;
            return false;
        }
        let stranger = row.stranger_ts > 0 && ts - row.stranger_ts <= STRANGER_MS;
        let mine = !stranger && row.own_ts > 0 && ts - row.own_ts <= CHAIN_MS;
        if mine {
            row.own_ts = ts;
        }
        mine
    }

    fn row(&mut self, ts: i64, target: &str, spell: &str) -> &mut DotSeen {
        let (target, spell) = (id_key_ref(target), id_key_ref(spell));
        let found = (self.seen.iter()).position(|r| r.target == target && r.spell == spell);
        let at = found.unwrap_or_else(|| {
            self.seen
                .retain(|r| ts - r.own_ts.max(r.stranger_ts) <= STRANGER_MS);
            self.seen.push(DotSeen {
                target: target.to_string(),
                spell: spell.to_string(),
                own_ts: 0,
                stranger_ts: 0,
            });
            self.seen.len() - 1
        });
        &mut self.seen[at]
    }
}
