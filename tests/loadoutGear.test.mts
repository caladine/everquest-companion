// loadoutGear.test.mts — what each class loadout has equipped (fork #43; src/shared/loadoutGear.ts): the snapshot
// store (keep, file, replace, forget, caps, a damaged file), which loadout an export is filed under (stated only,
// never inference), and the tags the Inventory tab draws, with the column and its filter (heldItems.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseInventoryDump } from '../src/main/outputs/inventoryParse'
import type { ClassAbbr, ComboInterval, ComboProvenance } from '../src/shared/classCombo'
import {
  EMPTY_LOADOUT_GEAR,
  PENDING_CAP,
  fileExport,
  filingKey,
  filings,
  forgetGear,
  gearItemKey,
  loadoutKey,
  loadoutTags,
  normalizeLoadoutGearState,
  normalizeLoadoutGearStore,
  noteExport,
  statedClassesAt,
  withCharacter,
  wornSnapshot,
  type GearSnapshot,
  type LoadoutGearState
} from '../src/shared/loadoutGear'
import { cellText, DEFAULT_HELD_COLUMNS, filterHeld, HELD_COLUMNS, judge, SOCKET_LANE, withLoadouts, type JudgedItem } from '../src/renderer/src/features/inventory/heldItems'

const H = 3_600_000
const T0 = Date.UTC(2026, 11, 18, 12)

const snap = (at: number, ...names: string[]): GearSnapshot => ({ at, slots: names.map((name, i) => ({ slot: ['primary', 'secondary', 'head', 'ear1'][i] ?? `s${String(i)}`, name })) })

function interval(startTs: number, endTs: number | null, classes: ClassAbbr[], provenance: ComboProvenance): ComboInterval {
  return {
    id: `ci${String(startTs)}`,
    startTs,
    endTs,
    startLo: startTs,
    startHi: startTs,
    endLo: endTs,
    endHi: endTs,
    startReason: provenance === 'who' ? 'who' : 'evidenceShift',
    expectedSlots: 3,
    slots: classes.map((c) => ({ candidates: [c], confidence: 1, provenance, because: [] })),
    levelLo: 50,
    levelHi: 50,
    evidenceCount: 10,
    userLocked: provenance === 'user'
  }
}

test('a snapshot is the export\'s worn slots: every filled equipment cell, nothing from bags, banks or sockets', () => {
  const dump = parseInventoryDump(readFileSync(join(import.meta.dirname, 'fixtures', 'Primitive_freeport-Inventory.txt'), 'utf8'))
  const s = wornSnapshot(dump, T0)
  assert.equal(s.at, T0)
  assert.ok(s.slots.length > 10 && s.slots.length <= 24, String(s.slots.length))
  assert.ok(s.slots.every((x) => !x.name.endsWith('(Exaltation)') && x.name !== 'Empty'))
  assert.deepEqual(new Set(s.slots.map((x) => x.slot)).size, s.slots.length, 'one entry per slot')
  assert.ok(s.slots.some((x) => x.slot === 'any1' && x.name === 'Brigandine Tunic +1'), 'the measured shape: Any Slot holds the tunic')
})

test('an export is kept once as pending, newest first, and the cap drops the oldest', () => {
  let s = noteExport(EMPTY_LOADOUT_GEAR, snap(T0, 'Sword'))
  assert.equal(noteExport(s, snap(T0, 'Sword')), s, 'the same export (its time) again changes nothing')
  s = noteExport(s, snap(T0 + H, 'Axe'))
  assert.deepEqual(s.pending.map((p) => p.at), [T0 + H, T0])
  for (let i = 2; i < PENDING_CAP + 5; i++) s = noteExport(s, snap(T0 + i * H, 'Axe'))
  assert.equal(s.pending.length, PENDING_CAP)
  assert.equal(s.pending[s.pending.length - 1].at, T0 + (PENDING_CAP + 4 - PENDING_CAP + 1) * H)
})

test('filing moves a pending export under its loadout and a newer one replaces it; an older one is dropped', () => {
  let s = noteExport(noteExport(EMPTY_LOADOUT_GEAR, snap(T0, 'Old Sword')), snap(T0 + H, 'New Sword'))
  s = fileExport(s, T0 + H, ['PAL', 'BRD', 'ROG'])
  assert.deepEqual(s.loadouts.map((l) => [l.classes.join('/'), l.at]), [['PAL/BRD/ROG', T0 + H]])
  // the same classes in another order are the same loadout; the older export loses and leaves pending
  s = fileExport(s, T0, ['ROG', 'PAL', 'BRD'])
  assert.deepEqual(s.loadouts.map((l) => l.slots[0].name), ['New Sword'])
  assert.deepEqual(s.pending, [])
  s = noteExport(s, snap(T0 + 2 * H, 'Newest Sword'))
  s = fileExport(s, T0 + 2 * H, ['BRD', 'ROG', 'PAL'])
  assert.deepEqual(s.loadouts.map((l) => [l.classes.join('/'), l.slots[0].name]), [['BRD/ROG/PAL', 'Newest Sword']], 'replaced, labelled by the newest /who order')
  assert.equal(fileExport(s, 12345, ['WAR']), s, 'an export that is not pending changes nothing')
  assert.equal(noteExport(s, snap(T0 + 2 * H, 'x')), s, 'a filed export read again is not pending again')
})

test('forget takes off one loadout or one pending export', () => {
  let s = noteExport(EMPTY_LOADOUT_GEAR, snap(T0, 'A'))
  s = fileExport(s, T0, ['WAR', 'CLR'])
  s = noteExport(s, snap(T0 + H, 'B'))
  assert.deepEqual(forgetGear(s, { loadout: loadoutKey(['CLR', 'WAR']) }).loadouts, [])
  assert.deepEqual(forgetGear(s, { pending: T0 + H }).pending, [])
  assert.equal(forgetGear(s, { loadout: 'NEC' }).loadouts.length, 1)
})

test('a damaged or hand-edited store reads as what is valid in it', () => {
  const s = normalizeLoadoutGearState({
    loadouts: [
      { at: T0, classes: ['WAR', 'WAR'], slots: [] },
      { at: T0, classes: ['XYZ'], slots: [] },
      { at: 'soon', classes: ['WAR'], slots: [] },
      { at: T0, classes: ['WAR', 'CLR'], slots: [{ slot: 'primary', name: 'Sword' }, { slot: '', name: 'x' }, { slot: 'head', name: ' ' }, 7] },
      { at: T0 - H, classes: ['CLR', 'WAR'], slots: [{ slot: 'primary', name: 'Older' }] }
    ],
    pending: [{ at: T0, slots: [] }, { at: T0 + H, slots: [] }, { at: T0 + H, slots: [] }, null]
  })
  assert.deepEqual(s.loadouts, [{ at: T0, classes: ['WAR', 'CLR'], slots: [{ slot: 'primary', name: 'Sword' }] }])
  assert.deepEqual(s.pending.map((p) => p.at), [T0 + H], 'a pending export already filed, or twice, is kept once')
  assert.deepEqual(normalizeLoadoutGearState('nope'), EMPTY_LOADOUT_GEAR)
  assert.deepEqual(normalizeLoadoutGearStore([1, 2]), {})
  const store = withCharacter(withCharacter({}, 'a_oggok', s), 'b_oggok', EMPTY_LOADOUT_GEAR)
  assert.deepEqual(Object.keys(withCharacter(store, 'a_oggok', s)), ['b_oggok', 'a_oggok'], 'the last written is filed last')
})

test('an export is filed only under a STATED loadout: /who or the player, every slot one class, not uncertain', () => {
  const intervals = [
    interval(T0, T0 + 2 * H, ['PAL', 'BRD', 'ROG'], 'who'),
    interval(T0 + 2 * H, T0 + 4 * H, ['SHD', 'RNG', 'SHM'], 'inferred'),
    interval(T0 + 4 * H, T0 + 6 * H, ['ENC', 'NEC'], 'user'),
    { ...interval(T0 + 6 * H, null, ['WAR', 'CLR', 'PAL'], 'who'), slots: [{ candidates: ['WAR'], confidence: 1, provenance: 'who', because: [] }, { candidates: ['CLR', 'PAL'], confidence: 0.5, provenance: 'inferred', because: [] }] }
  ]
  assert.deepEqual(statedClassesAt(intervals, T0 + H), ['PAL', 'BRD', 'ROG'])
  assert.equal(statedClassesAt(intervals, T0 + 3 * H), null, 'inference alone is never a filing: a silent swap would file under the old loadout')
  assert.deepEqual(statedClassesAt(intervals, T0 + 5 * H), ['ENC', 'NEC'])
  assert.equal(statedClassesAt(intervals, T0 + 7 * H), null, 'a slot still ambiguous')
  assert.equal(statedClassesAt(intervals, T0 - H), null, 'before the history')

  let s: LoadoutGearState = EMPTY_LOADOUT_GEAR
  for (const at of [T0 + H, T0 + 3 * H, T0 + 5 * H]) s = noteExport(s, snap(at, 'X'))
  const due = filings(s, intervals)
  assert.deepEqual(due, [{ at: T0 + 5 * H, classes: ['ENC', 'NEC'] }, { at: T0 + H, classes: ['PAL', 'BRD', 'ROG'] }])
  assert.deepEqual(filings(s, intervals, new Set([filingKey(due[0])])), [due[1]], 'a filing already asked is not asked again')
})

test('the tags: each item names the loadouts wearing it, matched on its name with its +N', () => {
  let s = noteExport(EMPTY_LOADOUT_GEAR, { at: T0, slots: [{ slot: 'primary', name: 'Fine Steel Sword +3' }, { slot: 'ear1', name: 'Gold Earring*' }, { slot: 'ear2', name: 'Gold Earring*' }] })
  s = fileExport(s, T0, ['WAR', 'BER'])
  s = noteExport(s, { at: T0 + H, slots: [{ slot: 'secondary', name: 'Fine Steel Sword +3' }] })
  s = fileExport(s, T0 + H, ['PAL', 'BRD', 'ROG'])
  const tags = loadoutTags(s)
  assert.deepEqual(tags.get('fine steel sword +3')?.map((t) => [t.label, t.slots]), [['PAL/BRD/ROG', ['secondary']], ['WAR/BER', ['primary']]])
  assert.deepEqual(tags.get('gold earring')?.map((t) => t.slots), [['ear1', 'ear2']], 'one tag per loadout, both its slots')
  assert.equal(tags.get('fine steel sword'), undefined, 'a +0 spare is not the +3 worn')
  assert.equal(gearItemKey('Fine Steel Sword +0'), 'fine steel sword')
  assert.equal(gearItemKey('Cloak of Flames +7 (Exaltation)'), 'cloak of flames +7')
})

test('Equipped in: a picker column, not a default (the defaults fit 1100 px), and a filter that counts', () => {
  assert.ok(HELD_COLUMNS.includes('loadouts'))
  assert.ok(!DEFAULT_HELD_COLUMNS.includes('loadouts'))
  const row = (name: string, loadouts?: JudgedItem['loadouts']): JudgedItem => ({
    ...judge({ id: `bags|${name}`, name, item: name, lane: 'bags', count: 1, spots: [], hosts: [] }, undefined, new Map(), new Map()),
    ...(loadouts === undefined ? {} : { loadouts })
  })
  const items = [row('Sword', [{ key: 'BER/WAR', label: 'WAR/BER', at: T0, slots: ['primary'] }, { key: 'BRD/PAL/ROG', label: 'PAL/BRD/ROG', at: T0, slots: ['secondary'] }]), row('Junk')]
  assert.equal(cellText(items[0], 'loadouts'), 'WAR/BER, PAL/BRD/ROG')
  assert.equal(cellText(items[1], 'loadouts'), '')
  const view = filterHeld(items, { query: '', place: null, use: 'loadout' })
  assert.deepEqual(view.shown.map((i) => i.name), ['Sword'])
  assert.equal(filterHeld(items, { query: '', place: null, use: null }).uses.get('loadout'), 1)
})

test('a row is tagged by the item it is: a spare copy is, a socket\'s content and an exaltation or ornament never are', () => {
  let s = noteExport(EMPTY_LOADOUT_GEAR, { at: T0, slots: [{ slot: 'face', name: 'Polished Mithril Mask' }] })
  s = fileExport(s, T0, ['WAR', 'BER'])
  const tags = loadoutTags(s)
  const row = (name: string, lane: string, gem?: 'Exaltation' | 'Ornament'): JudgedItem =>
    judge({ id: `${lane}|${name}`, name, item: name, lane, count: 1, spots: [], hosts: [], ...(gem === undefined ? {} : { gem }) }, undefined, new Map(), new Map())
  assert.equal(gearItemKey('Polished Mithril Mask (Exaltation)'), gearItemKey('Polished Mithril Mask'), 'the key alone cannot tell them apart')
  assert.deepEqual(withLoadouts(row('Polished Mithril Mask', 'bank'), tags).loadouts?.map((t) => t.label), ['WAR/BER'])
  assert.equal(withLoadouts(row('Polished Mithril Mask (Exaltation)', 'keyring', 'Exaltation'), tags).loadouts, undefined, 'a spare exaltation is not the worn mask')
  assert.equal(withLoadouts(row('Polished Mithril Mask', SOCKET_LANE), tags).loadouts, undefined)
})

test('a forgotten loadout or pending export stays forgotten when the same export file is read again', () => {
  const read = snap(T0, 'Sword')
  let s = fileExport(noteExport(EMPTY_LOADOUT_GEAR, read), T0, ['WAR', 'CLR'])
  s = forgetGear(s, { loadout: loadoutKey(['WAR', 'CLR']) })
  assert.equal(s.seen, T0, 'forgetting keeps the newest export time')
  assert.equal(noteExport(s, read), s, 'the next startup reads the same file: not kept again')
  let p = noteExport(s, snap(T0 + H, 'Axe'))
  p = forgetGear(p, { pending: T0 + H })
  assert.equal(noteExport(p, snap(T0 + H, 'Axe')), p, 'nor a forgotten pending export')
  assert.equal(noteExport(p, snap(T0 + 2 * H, 'Axe')).pending.length, 1, 'a newer export is')
  assert.equal(normalizeLoadoutGearState({ loadouts: [], pending: [], seen: T0 }).seen, T0, 'kept in the store')
  assert.equal(normalizeLoadoutGearState({ loadouts: [], pending: [], seen: 'x' }).seen, undefined)
})
