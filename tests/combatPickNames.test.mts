// The Combat tab's words for a pick: the closed picker names an unlisted fight from the snapshot, and the
// scope's "hidden" note follows the level on screen, not the remembered drill.
import test from 'node:test'
import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
import type { CombatSnapshot, HealingView } from '../src/shared/combat.ts'
import type { ScopeOption } from '../src/renderer/src/features/combat/dashboardData.ts'
// Resolve the renderer's Vite alias for these modules.
const aliases = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith('@shared/') ? new URL(`../src/shared/${specifier.slice(8)}`, import.meta.url).href : specifier, context)
} })
const { shownOption, triggerRow } = await import('../src/renderer/src/features/combat/fightPickerRows')
const { atTopLevel } = await import('../src/renderer/src/features/combat/SegmentPanel')
aliases.deregister()

const head: ScopeOption = { value: '__live__', label: 'Last fight - a bat', name: 'a bat', dps: 1, startTs: 9, durationSec: 1, live: false }
const opts = { head, rest: [] }

test('an unlisted fight is named from the snapshot, live or archived', () => {
  const snap = { selected: { id: 'e3', name: 'a gnoll', outDps: 40, durationSec: 12 }, segments: [] } as unknown as CombatSnapshot
  const row = triggerRow(opts, 'e3', null, shownOption(snap))
  assert.deepEqual([row?.name, row?.dps, row?.durationSec], ['a gnoll', 40, 12])
  const archived = { selected: null, archivedSelected: { id: 'a1', name: 'an orc', dps: 7, startTs: 100, durationSec: 5, archive: 'old.txt' } } as unknown as CombatSnapshot
  assert.equal(triggerRow(opts, 'a1', null, shownOption(archived))?.startTs, 100)
  assert.equal(triggerRow(opts, 'e9', null, shownOption(snap)), head, 'another fight\'s snapshot names nothing')
})

test('a remembered drill with no subject here still counts as the top level', () => {
  const drill = { kind: 'entity', entityId: 'pet:gone' } as const
  assert.equal(atTopLevel(undefined, drill, null), true)
  assert.equal(atTopLevel(undefined, drill, { crumb: 'x' }), false)
  const healing = { healers: [{ id: 'you', spells: [] }] } as unknown as HealingView
  assert.equal(atTopLevel(healing, drill, null), true)
  assert.equal(atTopLevel(healing, { kind: 'entity', entityId: 'you' }, null), false)
})
