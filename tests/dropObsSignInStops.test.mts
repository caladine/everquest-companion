// "Signed in as Kaltinril" beside "No Bot password is saved" (owner, 2026-12-23: "How can i be in both
// situations?"). The app's folder had been copied from another PC, so the password was saved and this PC
// could not unlock it. The stop now says that, and no name is shown as signed in while it stands.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WikiRefusal, type ObsClient } from '../src/main/dropObs/client'
import { drainOnce, newStatusCache } from '../src/main/dropObs/drain'
import { obsEvents } from '../src/main/dropObs/events'
import { correctOldStop, PASSWORD_LOCKED, PASSWORD_LOCKED_SAID, shownAccount } from '../src/main/dropObs/signInStops'
import { asState, defaultState, type ObsState } from '../src/main/dropObs/state'

const T0 = Date.UTC(2026, 11, 23, 21, 0, 0)
const saved = (over: Partial<ObsState> = {}): ObsState => ({ ...defaultState(), enabled: true, username: 'Kaltinril@companion', passwordEnc: 'x', signedInAs: 'Kaltinril', ...over })

test('a password that will not unlock stops sending with its own words, asks the wiki nothing, and shows nobody signed in', async () => {
  const state = saved()
  const never = (): never => assert.fail('the wiki was asked')
  const client = { account: () => null, forget: () => undefined, signIn: never, status: never, submit: never } as unknown as ObsClient
  const events = obsEvents([{ ts: T0 - 60_000, item: 'Item', source: 'a rat', zone: 'Befallen' }], { server: 'oggok', character: 'Primitive', players: new Set<string>(), now: T0 })
  assert.equal(events.length, 1)
  assert.equal(shownAccount(state), 'Kaltinril')
  const outcome = await drainOnce({ state, save: () => undefined, client, events: () => events, credentials: () => Promise.reject(new WikiRefusal(PASSWORD_LOCKED, 'x')), clientVersion: 't', now: () => T0, cache: newStatusCache() })
  assert.equal(outcome, 'stopped')
  assert.deepEqual(state.stopped, { code: PASSWORD_LOCKED, message: PASSWORD_LOCKED_SAID })
  assert.equal(shownAccount(state), '')
  assert.equal(state.passwordEnc, 'x', 'the saved password is left alone')
})

test('every stop over the sign-in shows nobody signed in; any other stop keeps the name', () => {
  const at = (code: string): string => shownAccount(saved({ stopped: { code, message: '' } }))
  for (const code of ['eoz-login', 'eqc-login-failed', 'eqc-no-password', PASSWORD_LOCKED, 'assertuserfailed', 'assertnameduserfailed']) assert.equal(at(code), '', code)
  for (const code of ['eoz-blocked', 'eoz-email', 'eoz-disabled', 'permissiondenied']) assert.equal(at(code), 'Kaltinril', code)
})

test('the old wrong words in a saved file are corrected, and only when a password is saved', () => {
  const old = { code: 'eqc-no-password', message: 'No Bot password is saved.' }
  const wrong = asState(JSON.parse(JSON.stringify(saved({ stopped: old }))))
  correctOldStop(wrong)
  assert.deepEqual(wrong.stopped, { code: PASSWORD_LOCKED, message: PASSWORD_LOCKED_SAID })
  const right = saved({ passwordEnc: '', stopped: old })
  correctOldStop(right)
  assert.deepEqual(right.stopped, old)
  const none = saved()
  correctOldStop(none)
  assert.equal(none.stopped, null)
})
