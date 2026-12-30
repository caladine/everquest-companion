// shared/overlayMouseHold.ts - how long a LOCKED overlay may hold the mouse over more than its lock, on Linux under X11
// (issue #62). On a Wayland desktop nothing says for sure that the pointer left: the page may get no `mouseleave`, and the X
// server keeps naming the last place inside our own window. So every hold ends by itself once nothing was heard of the mouse for
// a while. Main counts for the window (main/overlayMouseHold.ts), the page for what it draws (overlay/lockedMouse.ts).

/** What the page needs the whole window for: the title bar or a list, an open menu, or Zone & loot's interact mode. */
export type MouseHold = 'none' | 'mouse' | 'menu' | 'interact'

/**
 * With no page mouse event and no new place of the pointer for this long, the hold ends. A menu is read before it is
 * clicked, and interact mode was asked for by a key, so they get longer.
 */
export const HOLD_QUIET_MS: Readonly<Record<MouseHold, number>> = { none: 2_000, mouse: 2_000, menu: 5_000, interact: 5_000 }

/** The page says at most this often that its hold is still in use. */
export const HOLD_TELL_MS = 300
/** The watcher names an overlay again at most this often while the pointer moves in it: it renews a hold, and opens one that ended. */
export const HOLD_AGAIN_MS = 1_000
