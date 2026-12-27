// watchClose.ts - HEARING A CLEAN HANG-UP, for every holder of an engine connection.
//
// The line transport reports a stream that ends inside a message and says nothing about one that ends
// between two, so an engine that is simply gone left a client saying `ready` over a dead connection.
// The health probe, main's own link (engineLink.ts) and each window's (engineProvider.tsx) hear it here.

import { EngineError, type EngineClient } from './client'
import type { ByteChannel } from './ndjson'

/**
 * A channel that tells a SECOND listener about the end of the stream.
 *
 * `ByteChannel.onClose` registers ONE handler by contract (a stream with two readers is a stream
 * with a race), and the transport rightly claims it. This forwards rather than competes: the
 * transport's handler runs first and unchanged, then ours. Everything else passes straight through,
 * so this adds no behaviour of its own and cannot become a second opinion about the wire.
 */
export function watchClose(channel: ByteChannel, onEnd: () => void): ByteChannel {
  return {
    write: (chunk) => channel.write(chunk),
    onData: (handler) => channel.onData(handler),
    onClose: (handler) =>
      channel.onClose((error) => {
        handler(error)
        onEnd()
      }),
    close: () => channel.close()
  }
}

/**
 * `channel` for `client`, which is failed when the stream ends, so it stops saying `ready` over a
 * closed connection and rejects what is in flight. `current`: is this still the client's connection?
 */
export function failOnClose(channel: ByteChannel, client: EngineClient, current: () => boolean): ByteChannel {
  return watchClose(channel, () => {
    // One tick later: when the client failed this connection itself, its reason is the better
    // one and it has been reported by then. A connection since replaced is no news.
    queueMicrotask(() => {
      if (!current() || client.state === 'failed') return
      client.fail(new EngineError('unavailable', 'the engine closed the connection'))
    })
  })
}
