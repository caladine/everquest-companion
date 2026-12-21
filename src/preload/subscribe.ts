import { ipcRenderer } from 'electron'

// THE PLAIN PUSH SUBSCRIBE, written once. A bridge method that only hands main's payload to the
// callback and returns the unsubscribe is `push<T>(channel)`; one with no payload is
// `signal(channel)`. Each call to the returned function adds its own listener and its unsubscribe
// removes exactly that one, as the hand-written bodies did. Subscribes with logic of their own (a
// kind filter, overlay.ts `heldPush`, logStream.ts `sharedListener`) stay where they are.

/** A push from main carrying one payload, as a subscribe that returns its unsubscribe. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- `T` is the channel's payload, named by each caller
export function push<T>(channel: string): (cb: (v: T) => void) => () => void {
  return (cb) => {
    const listener = (_e: unknown, v: T): void => cb(v)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

/** A no-payload push from main, as a subscribe that returns its unsubscribe. */
export function signal(channel: string): (cb: () => void) => () => void {
  return (cb) => {
    const listener = (): void => cb()
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}
