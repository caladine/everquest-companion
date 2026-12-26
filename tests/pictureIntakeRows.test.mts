// An item window pasted anywhere finds its Gaps row before Gaps > Items was ever opened (2026-12-26): the rows come from
// the engine's snapshot, not only from the list the capture bar holds once it is on screen (pictureIntake.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import type { GapRow } from '../src/shared/gaps'

registerHooks({
  resolve: (spec, ctx, next) => next(spec.startsWith('@shared/') ? new URL(`../src/shared/${spec.slice(8)}`, import.meta.url).href : spec, ctx)
})

const row = { domain: 'item', name: 'Ruined Robe', kinds: [], count: 1, first: '', last: '', details: {} } as unknown as GapRow
const LINES = ['Ruined Rob', 'AC: 4', 'WT: 1.0 Size: MEDIUM', 'Class: ALL', 'Race: ALL', 'Slot: CHEST']

const kept = new Map<string, string>()
const eq: Record<string, unknown> = {
  pictureLog: () => undefined,
  shotReadText: () => Promise.resolve({ lines: LINES, titleLines: [], ms: 1 }),
  shotReadItem: () => Promise.resolve({ read: { name: 'Ruined Rob', statsblock: '\nSlot: CHEST<br>\nAC: 4<br>\nWT: 1.0 Size: MEDIUM<br>\nClass: ALL<br>\nRace: ALL<br>', unread: [] }, lines: LINES, icons: [], known: [], ms: 1 }),
  getModuleSnapshot: () => Promise.resolve({ state: { rows: [row], character: 'Test' } }),
  gapUnknownItems: () => Promise.resolve([])
}
Object.assign(globalThis, {
  window: { eq: new Proxy(eq, { get: (t, k) => t[String(k)] ?? (() => Promise.resolve(null)) }), addEventListener: () => undefined, removeEventListener: () => undefined },
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
})

test('a window read a letter short lands on its row with the Items list never opened', async () => {
  const { readAndRoute } = await import('../src/renderer/src/features/gaps/pictureIntake')
  const { itemRowNamesNow } = await import('../src/renderer/src/features/gaps/itemShotsStore')
  assert.deepEqual(itemRowNamesNow(), [], 'the capture bar has not been on screen')
  const out = await readAndRoute(new Uint8Array(), {}, 'paste')
  assert.deepEqual([out.kind, out.text], ['item', 'Item window → Ruined Robe.'])
})
