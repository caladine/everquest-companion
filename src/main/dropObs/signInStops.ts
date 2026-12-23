// dropObs/signInStops.ts — the stops that mean "you are not signed in", and the one for a saved Bot
// password this computer cannot unlock. Electron-free.
//
// The card said "Signed in as Kaltinril" beside "Sending stopped. No Bot password is saved." (owner,
// 2026-12-23: "How can i be in both situations?"). Neither was true: the password was saved, on another
// PC, and Windows would not unlock it on this one; "signed in" was the last sign-in that had worked.

import type { ObsState } from './state'

/** A Bot password is saved, but the OS will not decrypt it here. */
export const PASSWORD_LOCKED = 'eqc-password-locked'

export const PASSWORD_LOCKED_SAID =
  'Your saved Bot password cannot be unlocked on this computer. This happens when the app\'s files were copied from another computer or Windows account. Paste the Bot password again under Preferences, Loot to the wiki.'

/** Stops that end the sign-in, so no name is shown as signed in while one stands. */
const SIGN_IN_STOPS = new Set(['eoz-login', 'eqc-login-failed', 'eqc-no-password', PASSWORD_LOCKED, 'assertuserfailed', 'assertnameduserfailed'])

/** The account to show as signed in: the one last proved, unless sending stopped over the sign-in. */
export const shownAccount = (s: Pick<ObsState, 'signedInAs' | 'stopped'>): string => (s.stopped !== null && SIGN_IN_STOPS.has(s.stopped.code) ? '' : s.signedInAs)

/** A stop from before 2026-12-23 said "No Bot password is saved" for a saved one that would not unlock. */
export function correctOldStop(s: Pick<ObsState, 'passwordEnc' | 'stopped'>): void {
  if (s.stopped?.code === 'eqc-no-password' && s.passwordEnc !== '') s.stopped = { code: PASSWORD_LOCKED, message: PASSWORD_LOCKED_SAID }
}
