// Con levels kept for every mob (owner, 2026-11-28: "if I con something we should store details about
// its level range") and the rows they make: an NPC page with no level gets "Add level to page", whose
// Copy fills only the empty level; a named NPC's page with no spawn point and no /loc of the player's
// gets a "Needs a look" row with no Copy (src/shared/gapLevelUpdates.ts, gaps_cons.rs).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONTRADICT_MIN_CONS, GENERIC_MIN_CONS, levelSay, npcPageRows } from '../src/shared/gapLevelUpdates'
import { levelOffer } from '../src/shared/gapLevels'
import { deriveGaps } from '../src/shared/gapDerive'
import { gapJob } from '../src/shared/gapJob'
import { updateWhy } from '../src/shared/gapUpdateWhy'
import { gapActions, type GapRow, type GapsSnap } from '../src/shared/gaps'
import { stillNeeded, wikiPageText } from '../src/shared/wikiPage'
import { mergeMobPage } from '../src/shared/gapPageMerge'
import { shippedMobCopy } from '../src/shared/gapShipped'
import { joinMobCons, type MobCon } from '../src/shared/zoneTallies'
import { mergeGaps } from '../src/shared/logArchive/mergeGaps'
import type { MobEntry } from '../src/shared/mobTypes'

const catalog = [
  { page: 'Bilbis Briar', name: 'Bilbis Briar', zones: ['Rivervale'], loc: [{ ns: 1, ew: 2 }] },
  { page: 'Scribe Noglleg', name: 'Scribe Noglleg', zones: ['The Rathe Mountains'], merchant: true, level: '?' },
  { page: 'Leveled Larry', name: 'Leveled Larry', zones: ['Rivervale'], level: '12', loc: [{ ns: 1, ew: 2 }] },
  { page: 'Lost Larry', name: 'Lost Larry', zones: ['Rivervale'], level: '12' },
  { page: 'A kobold (Rathe Mountains)', name: 'a kobold', zones: ['The Rathe Mountains'] },
  { page: 'Twin (Qeynos)', name: 'Twin', zones: ['North Qeynos'] }
] as unknown as MobEntry[]

/** One (mob, zone) tally: a level or `[min, max]`, its cons (1) and whether a con said rare. */
const con = (mob: string, zone: string, levels: number | [number, number], more: { n?: number; rare?: boolean } = {}): MobCon => {
  const [min, max] = typeof levels === 'number' ? [levels, levels] : levels
  return { mob, zone, min, max, n: more.n ?? 1, ...(more.rare === true ? { rare: true as const } : {}) }
}
const at = (mob: string, zone: string): { mob: string; zone: string; points: number[][] } => ({ mob, zone, points: [[-2054, 1941, 2]] })
const shape = (rows: ReturnType<typeof npcPageRows>): string[][] =>
  rows.map((r) => [r.domain, r.name, r.levelUpdate === undefined ? '-' : `${String(r.levelUpdate.min)}-${String(r.levelUpdate.max)}`, r.locUpdate === undefined ? '-' : 'loc', r.lookHint === undefined ? '-' : 'look', (r.lookFor ?? []).join('; ')])

test('A NAMED NPC PAGE WITH NO LEVEL IS AN "ADD LEVEL" ROW FROM ONE CON; A GENERIC MOB NEEDS SEVERAL; A STATED LEVEL NEEDS NOTHING', () => {
  const rows = npcPageRows(
    [],
    [
      con('Bilbis Briar', 'Rivervale', 14),
      // Tiers of one zone are one tally.
      con('Bilbis Briar', 'Rivervale 4 (Refined)', 15),
      // An Adaptive tier is levelled to the player: left out.
      con('Bilbis Briar', 'Rivervale 2 (Adaptive)', 30),
      con('Leveled Larry', 'Rivervale', 12),
      con('a kobold', 'The Rathe Mountains', [2, 4], { n: GENERIC_MIN_CONS }),
      // Two pages of the name: the con's zone picks none here.
      con('Twin', 'Oasis of Marr', 30)
    ],
    catalog,
    () => false
  )
  assert.deepEqual(shape(rows), [
    ['mob', 'Bilbis Briar', '14-15', '-', '-', ''],
    ['mob', 'a kobold', '2-4', '-', '-', '']
  ])
  assert.equal(rows[1].levelUpdate?.generic, true)
  assert.deepEqual(npcPageRows([], [con('a kobold', 'The Rathe Mountains', 3, { n: GENERIC_MIN_CONS - 1 })], catalog, () => false), [], 'too few cons of a generic mob')
  assert.deepEqual(shape(npcPageRows([], [con('a kobold', 'The Rathe Mountains', 9, { rare: true })], catalog, () => false)), [['mob', 'a kobold', '9-9', '-', '-', 'location (/loc beside a kobold, then hail it)']], 'a rare creature is named')
  assert.deepEqual(npcPageRows([], [con('Bilbis Briar', 'Rivervale', 14)], catalog, (d, n) => d === 'mob' && n === 'Bilbis Briar'), [], 'a name the engine serves keeps its own row')
})

test('THE LOOK ASKS: NO SPAWN POINT AND NO /LOC IS A ROW WITH NO COPY; A LOCATION ROW TAKES ITS LEVEL OR ASKS FOR A CON', () => {
  // Lost Larry states a level and no spawn point, was conned and never placed: the look row.
  const look = npcPageRows([], [con('Lost Larry', 'Rivervale', 12)], catalog, () => false)
  assert.deepEqual(shape(look), [['mob', 'Lost Larry', '-', '-', 'look', 'location (/loc beside Lost Larry, then hail it)']])
  assert.equal(gapJob(look[0]), 'update')
  const [chip] = gapActions(look[0], 'unchecked')
  assert.equal(chip.label, 'Needs a look')
  assert.ok(chip.why.includes('no /loc beside Lost Larry') && chip.why.includes('/loc, then hail'), chip.why)
  assert.deepEqual(stillNeeded(look[0], [], {}), ['location (/loc beside Lost Larry, then hail it)'])
  // A placed merchant with no level: one row, location and level both, its Copy fills both.
  const both = npcPageRows([at('Scribe Noglleg', 'The Rathe Mountains')], [con('Scribe Noglleg', 'The Rathe Mountains', 40)], catalog, () => false)
  assert.deepEqual(shape(both), [['merchant', 'Scribe Noglleg', '40-40', 'loc', '-', '']])
  assert.equal(gapActions(both[0], 'unchecked')[0].label, 'Add location and level to page')
  const draft = wikiPageText(both[0], [], {})
  assert.ok(draft.includes('| level             = 40') && draft.includes('| location          = (-2054, 1941)\n'), `the page takes two numbers a point: ${draft}`)
  // Placed and never conned: the location row asks for a con.
  const asks = npcPageRows([at('Scribe Noglleg', 'The Rathe Mountains')], [], catalog, () => false)
  assert.deepEqual(shape(asks), [['merchant', 'Scribe Noglleg', '-', 'loc', '-', 'level (/con Scribe Noglleg)']])
  assert.deepEqual(stillNeeded(asks[0], [], {}), ['level (/con Scribe Noglleg)'])
})

test("THE LEVEL ROW SAYS WHY, AND ITS COPY FILLS ONLY THE PAGE'S EMPTY LEVEL", () => {
  const [row] = npcPageRows([], [con('Bilbis Briar', 'Rivervale', [14, 15], { n: 2 })], catalog, () => false)
  const [chip] = gapActions(row, 'unchecked')
  assert.equal(chip.label, 'Add level to page')
  assert.ok(chip.href?.includes('Bilbis_Briar') && chip.href.includes('action=edit'), chip.href)
  assert.deepEqual(updateWhy(row), [chip.why])
  assert.ok(chip.why.includes('14-15') && chip.why.includes('Rivervale'), chip.why)
  assert.deepEqual(stillNeeded(row, [], {}), [])
  // The player's loot and kills are on hand, and still only the level is filled.
  const draft = wikiPageText(row, [{ ts: 1, item: 'Rusty Dagger', source: 'Bilbis Briar', zone: 'Rivervale' }], {}, { mobLocs: [{ mob: 'Bilbis Briar', points: [[1, 2, 3]] }] })
  const live = '{{Namedmobpage\n| name              = Bilbis Briar\n| level             = \n| zone              = [[Rivervale]]\n| location          = \n| known_loot = \n}}'
  const merged = mergeMobPage(live, draft)
  assert.deepEqual(merged.filled, ['level'])
  assert.ok(merged.text.includes('| level             = 14-15'), merged.text)
  assert.deepEqual(mergeMobPage(live.replace('level             = ', 'level             = 13'), draft).filled, [], 'a stated level is never written over')
})

test('THE ARCHIVE AND ALL CHARACTERS JOIN CON LEVELS PER (MOB, ZONE): RANGE WIDENED, CONS ADDED, RARE KEPT', () => {
  assert.deepEqual(joinMobCons([con('a kobold', 'The Warrens', [3, 5], { n: 2 })], [con('A kobold', 'the warrens', [2, 4], { n: 3, rare: true }), con('a kobold', 'Rivervale', 1)]), [
    { mob: 'a kobold', zone: 'The Warrens', min: 2, max: 5, n: 5, rare: true },
    con('a kobold', 'Rivervale', 1)
  ])
  const snap = (mobCons?: MobCon[]): unknown => ({ rows: [], totals: {}, seen: {}, ...(mobCons === undefined ? {} : { mobCons }) })
  const merged = mergeGaps(snap(), snap([con('Bilbis Briar', 'Rivervale', 14)])) as { mobCons: MobCon[] }
  assert.deepEqual(merged.mobCons, [con('Bilbis Briar', 'Rivervale', 14)], 'a state from before con levels adds none')
})

test('THE DERIVATION JOINS THE LEVEL ROWS INTO MOBS AND MERCHANTS', () => {
  const engine = { rows: [], totals: {}, seen: {}, mobCons: [con('Bilbis Briar', 'Rivervale', 14)] } as unknown as GapsSnap
  const snap = deriveGaps(engine, { loot: [], kills: {}, cons: [] }, { catalog, groups: {}, aliases: {} })
  assert.deepEqual(snap.rows.map((r) => `${r.domain}|${r.name}|${r.levelUpdate?.page ?? ''}`), ['mob|Bilbis Briar|Bilbis Briar'])
  assert.equal(snap.totals.mob, 1)
})

test('A STATED LEVEL THE CONS CONTRADICT IS CALLED OUT: A NAMED NPC FROM SEVERAL CONS, A COMMON MOB ONLY IN ITS ONE ZONE AND ONLY WIDENED', () => {
  const pages = [
    { page: 'Leveled Larry', name: 'Leveled Larry', zones: ['Rivervale'], level: '30 - 32', loc: [{ ns: 1, ew: 2 }] },
    { page: 'A bat', name: 'a bat', zones: ['Rivervale'], level: '1-4' },
    { page: 'A skeleton', name: 'a skeleton', zones: ['Rivervale', 'Befallen'], level: '1-4' },
    { page: 'Hedged Harry', name: 'Hedged Harry', zones: ['Rivervale'], level: '~30', loc: [{ ns: 1, ew: 2 }] }
  ] as unknown as MobEntry[]
  const rows = (...cons: MobCon[]): string[] => npcPageRows([], cons, pages, () => false).flatMap((r) => (r.levelUpdate === undefined ? [] : [`${r.name} ${r.levelUpdate.stated ?? ''} -> ${String(r.levelUpdate.min)}-${String(r.levelUpdate.max)}`]))
  const n = CONTRADICT_MIN_CONS
  assert.deepEqual(rows(con('Leveled Larry', 'Rivervale', 12, { n }), con('a bat', 'Rivervale', [3, 7], { n })), ['Leveled Larry 30 - 32 -> 12-12', 'a bat 1-4 -> 3-7'])
  assert.deepEqual(rows(con('Leveled Larry', 'Rivervale', 12, { n: n - 1 })), [], 'one odd con is not enough')
  assert.deepEqual(rows(con('Leveled Larry', 'Rivervale', 31, { n }), con('a bat', 'Rivervale', [2, 3], { n })), [], 'inside the range is no contradiction')
  assert.deepEqual(rows(con('Leveled Larry', 'Rivervale', 33, { n })), [], 'one level off is no row')
  assert.deepEqual(rows(con('a skeleton', 'Rivervale', 20, { n: 50 })), [], 'a page about several zones is left alone')
  assert.deepEqual(rows(con('Hedged Harry', 'Rivervale', 12, { n })), [], 'a hedged level is left alone')
  assert.deepEqual(rows(con('Leveled Larry', 'Rivervale 4 (Refined)', 12, { n })), [], "a tier's level says nothing of the page's")
  const [larry] = npcPageRows([], [con('Leveled Larry', 'Rivervale', 12, { n })], pages, () => false)
  assert.equal(gapJob(larry), 'update')
  assert.equal(gapActions(larry, 'unchecked')[0].label, 'Check level on page')
  assert.ok(updateWhy(larry)[0].includes('says level 30 - 32') && updateWhy(larry)[0].includes('say 12'))
})

test("A COMMON MOB WHOSE PAGE IS TITLED LIKE A NAME IS STILL ONLY WIDENED, AND THE ROW NAMES THE UNTIERED ZONE", () => {
  const pages = [{ page: 'A scourgetail scorpion', name: 'Scourgetail Scorpion', zones: ['Rivervale'], level: '14' }] as unknown as MobEntry[]
  const cons = [con('a scourgetail scorpion', 'Rivervale 4 (Refined)', 40, { n: 5 }), con('a scourgetail scorpion', 'Rivervale', [17, 18], { n: 3 })]
  const [row] = npcPageRows([], cons, pages, () => false)
  assert.equal(row.levelUpdate?.zone, 'Rivervale')
  assert.equal(levelSay(row), 'widen')
  const live = '{{Namedmobpage\n| name              = Scourgetail Scorpion\n| level             = 14\n}}'
  const draft = live.replace('= 14', '= 17-18')
  assert.match(mergeMobPage(live, draft, new Set(['level']), levelSay(row)).text, /= 14-18\n/)
  assert.deepEqual(shippedMobCopy(pages[0], draft, levelSay(row)).stated.map((s) => s.value), ['14-18'])
})

test('AN ORDINARY ROW OFFERS A LEVEL ONLY FOR A NAMED NPC, FROM SEVERAL CONS, OUTSIDE ANY TIER', () => {
  const row = (name: string, n: number, zone = 'Rivervale'): GapRow =>
    ({ name, details: { samples: [], cons: { entries: [{ name: 'L55 indifferent', n }], distinct: 1 }, zones: { entries: [{ name: zone, n }], distinct: 1 } } }) as unknown as GapRow
  assert.equal(levelSay(row('Leveled Larry', 3)), 'replace')
  assert.equal(levelSay(row('Leveled Larry', 2)), undefined)
  assert.equal(levelSay(row('Leveled Larry', 3, 'Rivervale 4 (Adaptive)')), undefined)
  assert.equal(levelSay(row('a skeleton', 50)), undefined)
  const live = '{{Namedmobpage\n| name              = Leveled Larry\n| level             = 30\n}}'
  const weak = mergeMobPage(live, live.replace('30', '55'), new Set(['level']))
  assert.equal(weak.text, live)
  assert.deepEqual([weak.differs, weak.leftover], [[], [{ field: 'level', value: '30-55', why: 'has content' }]])
})

test("COPY'S OFFER FOR A LEVEL: WIDENED FOR A COMMON MOB, THE PLAYER'S FOR A NAMED ONE FAR OFF, NOTHING WHEN IT FITS", () => {
  assert.deepEqual(levelOffer('1 - 20', '8-10', 'widen'), {})
  assert.deepEqual(levelOffer('8-12', '14', 'widen'), { offer: '8-14' })
  assert.deepEqual(levelOffer('30-32', '12', 'replace'), { offer: '12' })
  assert.deepEqual(levelOffer('30-32', '33', 'replace'), { offer: '30-33' })
  assert.equal(levelOffer('8 (Befallen), 12-14 (Unrest)', '20', 'widen'), undefined)
  const live = '{{Namedmobpage\n| name              = a skeleton\n| level             = 8-12\n}}'
  const draft = live.replace('8-12', '14')
  assert.deepEqual(mergeMobPage(live, draft, new Set(), 'widen').differs, [{ field: 'level', page: '8-12', value: '8-14', mine: '14', used: false }])
  assert.equal(mergeMobPage(live, draft, new Set(['level']), 'widen').text, live.replace('8-12', '8-14'))
  assert.deepEqual(mergeMobPage(live, live.replace('8-12', '9-10')), { text: live, filled: [], leftover: [], differs: [], used: [] })
})
