// loadoutGear.test.mts — what each class loadout has equipped (fork #43; src/shared/loadoutGear.ts, loadoutWho.ts, the
// Inventory tab's words in loadoutWords.ts): the pending store (keep, dismiss sticks, caps, a damaged file), filing
// only on the player's click (under a named loadout or a new one; a newer snapshot is never replaced by an older
// export), rename and forget, the guess (gear, then /who classes and race, then a new name), the stale warning, the
// own /who row with its race, and the tags the Inventory tab draws, with the column, its default and its filter.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseInventoryDump } from '../src/main/outputs/inventoryParse'
import {
  EMPTY_LOADOUT_GEAR,
  PENDING_CAP,
  STALE_DAYS,
  addLoadout,
  fileExport,
  forgetGear,
  gearItemKey,
  gearOverlap,
  guessLoadout,
  hasFiledGear,
  loadoutTags,
  normalizeLoadoutGearState,
  normalizeLoadoutGearStore,
  noteExport,
  renameLoadout,
  staleReason,
  withCharacter,
  wornSnapshot,
  type LoadoutGearState,
  type PendingExport
} from '../src/shared/loadoutGear'
import { ownWhoBefore, ownWhoRow } from '../src/shared/loadoutWho'
import { cellText, defaultHeldColumns, DEFAULT_HELD_COLUMNS, filterHeld, HELD_COLUMNS, judge, SOCKET_LANE, withLoadouts, type JudgedItem } from '../src/renderer/src/features/inventory/heldItems'
import { guessWords, loadoutsHover, NO_SNAPSHOT, PENDING_WARNING, staleWords, TAGS_NOTE, whoWords } from '../src/renderer/src/features/inventory/loadoutWords'

const H = 3_600_000
const DAY = 24 * H
const T0 = Date.UTC(2026, 11, 18, 12)
const SLOTS = ['primary', 'secondary', 'head', 'ear1', 'chest', 'legs']

const exp = (at: number, names: string[], who?: PendingExport['who']): PendingExport => ({
  at,
  slots: names.map((name, i) => ({ slot: SLOTS[i] ?? `s${String(i)}`, name })),
  ...(who === undefined ? {} : { who })
})

/** One loadout's id by its name. */
const idOf = (s: LoadoutGearState, name: string): string => {
  const l = s.loadouts.find((x) => x.name === name)
  assert.ok(l, `no loadout ${name}`)
  return l.id
}

test('a snapshot is the export\'s worn slots: every filled equipment cell, nothing from bags, banks or sockets', () => {
  const dump = parseInventoryDump(readFileSync(join(import.meta.dirname, 'fixtures', 'Primitive_freeport-Inventory.txt'), 'utf8'))
  const s = wornSnapshot(dump, T0)
  assert.equal(s.at, T0)
  assert.ok(s.slots.length > 10 && s.slots.length <= 24, String(s.slots.length))
  assert.ok(s.slots.every((x) => !x.name.endsWith('(Exaltation)') && x.name !== 'Empty'))
  assert.equal(new Set(s.slots.map((x) => x.slot)).size, s.slots.length, 'one entry per slot')
  assert.ok(s.slots.some((x) => x.slot === 'any1' && x.name === 'Brigandine Tunic +1'), 'the measured shape: Any Slot holds the tunic')
})

test('an export is kept once as pending, newest first; the cap drops the oldest; nothing is filed by itself', () => {
  let s = noteExport(EMPTY_LOADOUT_GEAR, exp(T0, ['Sword']))
  assert.equal(noteExport(s, exp(T0, ['Sword'])), s, 'the same export (its time) again changes nothing')
  s = noteExport(s, exp(T0 + H, ['Axe']))
  assert.deepEqual(s.pending.map((p) => p.at), [T0 + H, T0])
  assert.deepEqual(s.loadouts, [], 'no loadout is made or filed without the click')
  for (let i = 2; i < PENDING_CAP + 5; i++) s = noteExport(s, exp(T0 + i * H, ['Axe']))
  assert.equal(s.pending.length, PENDING_CAP)
  assert.equal(s.pending[s.pending.length - 1].at, T0 + 5 * H)
})

test('filing on the click: a new named loadout, then a newer export replaces its gear, an older one never does', () => {
  const who = { at: T0 - 60_000, classes: ['PAL', 'BRD', 'ROG'] as const, race: 'Dark Elf' }
  let s = noteExport(EMPTY_LOADOUT_GEAR, exp(T0, ['Old Sword'], { ...who, classes: [...who.classes] }))
  s = fileExport(s, T0, { name: '  Tank  ' })
  assert.deepEqual(s.loadouts.map((l) => [l.name, l.classes.join('/'), l.race, l.snapshot?.at]), [['Tank', 'PAL/BRD/ROG', 'Dark Elf', T0]])
  assert.deepEqual(s.pending, [])
  const tank = idOf(s, 'Tank')
  s = noteExport(s, exp(T0 + H, ['New Sword']))
  s = fileExport(s, T0 + H, { id: tank })
  assert.equal(s.loadouts[0].snapshot?.slots[0].name, 'New Sword')
  assert.equal(s.loadouts[0].classes.join('/'), 'PAL/BRD/ROG', 'an export with no /who keeps the loadout\'s classes')
  assert.equal(fileExport(s, 12345, { id: tank }), s, 'an export that is not pending changes nothing')
  assert.equal(fileExport(s, T0 + H, { name: '   ' }), s)
  // an older export read late (dismissed or not) is not news: `seen`
  assert.equal(noteExport(s, exp(T0 + H / 2, ['x'])), s)
})

test('two loadouts with the same classes stay two, and each keeps its own gear', () => {
  const who = (at: number): PendingExport['who'] => ({ at, classes: ['WAR', 'CLR', 'SHM'] })
  let s = fileExport(noteExport(EMPTY_LOADOUT_GEAR, exp(T0, ['Shield'], who(T0))), T0, { name: 'Tank' })
  s = fileExport(noteExport(s, exp(T0 + H, ['Two Hander'], who(T0 + H))), T0 + H, { name: 'DPS' })
  assert.deepEqual(s.loadouts.map((l) => [l.name, l.snapshot?.slots[0].name]), [['Tank', 'Shield'], ['DPS', 'Two Hander']])
  assert.notEqual(idOf(s, 'Tank'), idOf(s, 'DPS'))
})

test('rename, add by name, forget a loadout, dismiss a pending export: each sticks', () => {
  let s = fileExport(noteExport(EMPTY_LOADOUT_GEAR, exp(T0, ['A'])), T0, { name: 'Tank' })
  const tank = idOf(s, 'Tank')
  s = renameLoadout(s, tank, 'Main tank')
  assert.equal(s.loadouts[0].name, 'Main tank')
  assert.equal(renameLoadout(s, tank, ''), s)
  s = addLoadout(s, 'Crafting', T0 + 1)
  assert.equal(s.loadouts.find((l) => l.name === 'Crafting')?.snapshot, null, 'named before any export is filed')
  assert.equal(hasFiledGear(addLoadout(EMPTY_LOADOUT_GEAR, 'X', T0)), false)
  assert.equal(hasFiledGear(s), true)
  s = forgetGear(s, { loadout: tank })
  assert.deepEqual(s.loadouts.map((l) => l.name), ['Crafting'])
  assert.equal(noteExport(s, exp(T0, ['A'])), s, 'the forgotten loadout\'s export, read again at startup, does not come back')
  let p = noteExport(s, exp(T0 + H, ['B']))
  p = forgetGear(p, { pending: T0 + H })
  assert.equal(noteExport(p, exp(T0 + H, ['B'])), p, 'nor a dismissed one')
  assert.equal(noteExport(p, exp(T0 + 2 * H, ['B'])).pending.length, 1, 'a newer export is')
})

test('a damaged or hand-edited store reads as what is valid in it; the first build\'s shape is named by its classes', () => {
  const s = normalizeLoadoutGearState({
    loadouts: [
      { id: 'a', name: ' ', snapshot: null },
      { id: 'b', name: 'Tank', classes: ['WAR', 'WAR'], snapshot: { at: T0, slots: [{ slot: 'primary', name: 'Sword' }, { slot: '', name: 'x' }, 7] } },
      { id: 'b', name: 'Dup', snapshot: null },
      { at: T0 - H, classes: ['CLR', 'WAR'], slots: [{ slot: 'primary', name: 'Older' }] }
    ],
    pending: [{ at: T0, slots: [] }, { at: T0 + H, slots: [], who: { at: T0, classes: ['XYZ'] } }, { at: T0 + H, slots: [] }, null]
  })
  assert.deepEqual(s.loadouts.map((l) => [l.id, l.name, l.classes.join('/'), l.snapshot?.slots.map((x) => x.name)]), [
    ['b', 'Tank', '', ['Sword']],
    ['c:CLR/WAR', 'CLR/WAR', 'CLR/WAR', ['Older']]
  ])
  assert.deepEqual(s.pending, [{ at: T0 + H, slots: [] }], 'a filed time is not pending, a bad /who is dropped, a repeat kept once')
  assert.equal(s.seen, T0 + H)
  assert.deepEqual(normalizeLoadoutGearState('nope'), EMPTY_LOADOUT_GEAR)
  assert.deepEqual(normalizeLoadoutGearStore([1, 2]), {})
  const store = withCharacter(withCharacter({}, 'a_oggok', s), 'b_oggok', EMPTY_LOADOUT_GEAR)
  assert.deepEqual(Object.keys(withCharacter(store, 'a_oggok', s)), ['b_oggok', 'a_oggok'], 'the last written is filed last')
})

test('the guess: the gear that overlaps most, then the /who classes and race, else a new loadout named after them', () => {
  const war = (at: number): PendingExport['who'] => ({ at, classes: ['WAR', 'CLR', 'SHM'], race: 'Ogre' })
  let s = fileExport(noteExport(EMPTY_LOADOUT_GEAR, exp(T0, ['Shield', 'Mace', 'Helm', 'Ear', 'Plate', 'Greaves'], war(T0))), T0, { name: 'Tank' })
  s = fileExport(noteExport(s, exp(T0 + H, ['Axe', 'Dagger', 'Cap', 'Ear', 'Leather', 'Pants'], war(T0 + H))), T0 + H, { name: 'DPS' })
  const tank = idOf(s, 'Tank')
  const next = exp(T0 + 2 * H, ['Shield', 'Mace', 'Helm', 'Ear', 'Plate', 'Kilt'], war(T0 + 2 * H))
  assert.deepEqual(gearOverlap(next, s.loadouts[0].snapshot ?? { at: 0, slots: [] }), { match: 5, of: 6 })
  assert.deepEqual(guessLoadout(s, next), { kind: 'gear', id: tank, match: 5, of: 6 }, 'same classes as DPS, but the gear says Tank')
  // gear that matches nothing: the /who decides only when ONE loadout has those classes
  const fresh = exp(T0 + 3 * H, ['a', 'b', 'c', 'd', 'e', 'f'], war(T0 + 3 * H))
  assert.equal(guessLoadout(s, fresh).kind, 'new', 'two loadouts with these classes: no /who guess')
  const solo = forgetGear(s, { loadout: idOf(s, 'DPS') })
  assert.deepEqual(guessLoadout(solo, fresh), { kind: 'who', id: tank })
  assert.equal(guessLoadout(solo, { ...fresh, who: { at: T0, classes: ['WAR', 'CLR', 'SHM'], race: 'Troll' } }).kind, 'new', 'another race is another loadout')
  assert.deepEqual(guessLoadout(EMPTY_LOADOUT_GEAR, fresh), { kind: 'new', name: 'WAR/CLR/SHM' })
  assert.deepEqual(guessLoadout(EMPTY_LOADOUT_GEAR, exp(T0, ['x'])), { kind: 'new', name: 'Loadout 1' })
  const named = fileExport(noteExport(EMPTY_LOADOUT_GEAR, exp(T0, ['q'])), T0, { name: 'WAR/CLR/SHM' })
  assert.deepEqual(guessLoadout(named, { ...fresh, who: { at: T0, classes: ['WAR', 'CLR', 'SHM'], race: 'Troll' } }), { kind: 'new', name: 'WAR/CLR/SHM (2)' })
  assert.equal(guessWords({ kind: 'gear', id: tank, match: 5, of: 6 }, s), "Picked because 5 of 6 slots match Tank's last export.")
})

test('stale: older than an unfiled export of the same classes, or STALE_DAYS old; the words say which', () => {
  const who = (at: number): PendingExport['who'] => ({ at, classes: ['PAL', 'BRD', 'ROG'] })
  const s = fileExport(noteExport(EMPTY_LOADOUT_GEAR, exp(T0, ['Sword'], who(T0))), T0, { name: 'Tank' })
  const tank = s.loadouts[0]
  assert.equal(staleReason(s, tank, T0 + DAY), null)
  assert.deepEqual(staleReason(s, tank, T0 + STALE_DAYS * DAY), { kind: 'old', days: STALE_DAYS })
  assert.equal(staleWords(s, tank, T0 + 9 * DAY), 'Check: 9 days old (stale after 7).')
  const newer = noteExport(s, exp(T0 + H, ['Axe'], who(T0 + H)))
  assert.deepEqual(staleReason(newer, tank, T0 + 2 * H), { kind: 'newer', at: T0 + H })
  assert.match(staleWords(newer, tank, T0 + 2 * H) ?? '', /^Check: an unfiled export of PAL\/BRD\/ROG from .+ is newer\.$/)
  assert.equal(staleReason(noteExport(s, exp(T0 + H, ['Axe'], { at: T0 + H, classes: ['WAR'] })), tank, T0 + 2 * H), null, 'another class set is not this loadout')
})

test('the own /who row: classes in their order, the race, any of the character\'s names; the newest before the export', () => {
  const names = new Set(['primitive'])
  assert.deepEqual(ownWhoRow('[Tue Jul 28 20:16:48 2026] [17 PAL/MNK/ENC] Primitive (Dark Elf)  ZONE: The City of Guk (guktop)  ', names), {
    at: new Date(2026, 6, 28, 20, 16, 48).getTime(),
    classes: ['PAL', 'MNK', 'ENC'],
    race: 'Dark Elf'
  })
  assert.equal(ownWhoRow('[Tue Jul 28 20:16:48 2026] [17 PAL/MNK/ENC] Someoneelse (Dark Elf)  ZONE: guk', names), null, 'another player')
  assert.equal(ownWhoRow('[Tue Jul 28 20:16:48 2026] AFK [17 WAR] Primitive (Ogre) <Guild Name>  ZONE: guk', names)?.race, 'Ogre')
  const log = [
    '[Tue Jul 28 14:11:26 2026] [7 CLR/BER] Primitive (Froglok)  ZONE: West Commonlands (commons)  ',
    '[Tue Jul 28 14:14:48 2026] [7 PAL/ENC] Primitive (Froglok)  ZONE: West Commonlands (commons)  ',
    '[Tue Jul 28 17:25:15 2026] [10 PAL/ROG/ENC] Primitive (Froglok)  ZONE: The Ocean of Tears (oot)  '
  ].join('\r\n')
  const at = new Date(2026, 6, 28, 15, 0, 0).getTime()
  assert.deepEqual(ownWhoBefore(log, ['Primitive'], at)?.classes, ['PAL', 'ENC'], 'the newest before, never one after')
  assert.equal(ownWhoBefore(log, ['Primitive'], new Date(2026, 6, 28, 14, 0, 0).getTime()), null)
  assert.equal(whoWords(exp(at, ['x'], { at: at - 30_000, classes: ['PAL', 'ENC'], race: 'Froglok' })), '/who just before it: PAL/ENC, Froglok.')
  assert.equal(whoWords(exp(at, ['x'])), 'No /who of yours found before this export.')
})

test('the tags: each item names the loadouts wearing it by the player\'s name, matched on its name with its +N', () => {
  let s = noteExport(EMPTY_LOADOUT_GEAR, { at: T0, slots: [{ slot: 'primary', name: 'Fine Steel Sword +3' }, { slot: 'ear1', name: 'Gold Earring*' }, { slot: 'ear2', name: 'Gold Earring*' }] })
  s = fileExport(s, T0, { name: 'Tank' })
  s = noteExport(s, { at: T0 + H, slots: [{ slot: 'secondary', name: 'Fine Steel Sword +3' }], who: { at: T0 + H, classes: ['PAL', 'BRD', 'ROG'] } })
  s = fileExport(s, T0 + H, { name: 'DPS' })
  s = addLoadout(s, 'Crafting', T0 + 2 * H)
  const tags = loadoutTags(s)
  assert.deepEqual(tags.get('fine steel sword +3')?.map((t) => [t.label, t.classes, t.slots]), [['DPS', 'PAL/BRD/ROG', ['secondary']], ['Tank', '', ['primary']]])
  assert.deepEqual(tags.get('gold earring')?.map((t) => t.slots), [['ear1', 'ear2']], 'one tag per loadout, both its slots')
  assert.equal(tags.get('fine steel sword'), undefined, 'a +0 spare is not the +3 worn')
  assert.equal(gearItemKey('Cloak of Flames +7 (Exaltation)'), 'cloak of flames +7')
  const hover = loadoutsHover(tags.get('fine steel sword +3') ?? [], s, T0 + 3 * H) ?? ''
  assert.match(hover, /^Equipped in these loadouts, as their last export showed:\nDPS \(PAL\/BRD\/ROG\): Secondary, export of /)
  assert.ok(hover.includes(`Crafting: not checked. ${NO_SNAPSHOT}`), 'a loadout with no export says so instead of showing no tag')
  assert.ok(hover.endsWith(TAGS_NOTE))
  assert.ok((loadoutsHover([], s, T0) ?? '').startsWith('No saved loadout had it equipped in its last export.'))
  assert.equal(loadoutsHover([], EMPTY_LOADOUT_GEAR, T0), undefined)
})

test('the warnings read as the owner asked', () => {
  assert.equal(PENDING_WARNING, "Check this is the loadout you're wearing. The app can't see loadout swaps.")
  assert.ok(TAGS_NOTE.startsWith('Tags come from your last export of each loadout. Before destroying an item, check it in game.'))
})

test('Equipped in: in the picker, a default once an export is filed, and a filter that counts', () => {
  assert.ok(HELD_COLUMNS.includes('loadouts'))
  assert.ok(!DEFAULT_HELD_COLUMNS.includes('loadouts'), 'not before anything is filed: the defaults fit 1100 px')
  assert.deepEqual(defaultHeldColumns(false), DEFAULT_HELD_COLUMNS)
  assert.deepEqual(defaultHeldColumns(true), [...DEFAULT_HELD_COLUMNS, 'loadouts'])
  const row = (name: string, loadouts?: JudgedItem['loadouts']): JudgedItem => ({
    ...judge({ id: `bags|${name}`, name, item: name, lane: 'bags', count: 1, spots: [], hosts: [] }, undefined, new Map(), new Map()),
    ...(loadouts === undefined ? {} : { loadouts })
  })
  const items = [row('Sword', [{ id: 'a', label: 'DPS', classes: 'WAR/BER', at: T0, slots: ['primary'] }, { id: 'b', label: 'Tank', classes: '', at: T0, slots: ['secondary'] }]), row('Junk')]
  assert.equal(cellText(items[0], 'loadouts'), 'DPS, Tank')
  assert.equal(cellText(items[1], 'loadouts'), '')
  assert.deepEqual(filterHeld(items, { query: '', place: null, use: 'loadout' }).shown.map((i) => i.name), ['Sword'])
  assert.equal(filterHeld(items, { query: '', place: null, use: null }).uses.get('loadout'), 1)
})

test('a row is tagged by the item it is: a spare copy is, a socket\'s content and an exaltation or ornament never are', () => {
  const s = fileExport(noteExport(EMPTY_LOADOUT_GEAR, { at: T0, slots: [{ slot: 'face', name: 'Polished Mithril Mask' }] }), T0, { name: 'Tank' })
  const tags = loadoutTags(s)
  const row = (name: string, lane: string, gem?: 'Exaltation' | 'Ornament'): JudgedItem =>
    judge({ id: `${lane}|${name}`, name, item: name, lane, count: 1, spots: [], hosts: [], ...(gem === undefined ? {} : { gem }) }, undefined, new Map(), new Map())
  assert.deepEqual(withLoadouts(row('Polished Mithril Mask', 'bank'), tags).loadouts?.map((t) => t.label), ['Tank'])
  assert.equal(withLoadouts(row('Polished Mithril Mask (Exaltation)', 'keyring', 'Exaltation'), tags).loadouts, undefined)
  assert.equal(withLoadouts(row('Polished Mithril Mask', SOCKET_LANE), tags).loadouts, undefined)
})
