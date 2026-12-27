// A SPELL'S UPGRADE COST IN MOTES (src/shared/spellMotes.ts). The owner, 2026-12-27: "sort of useless to list how many
// points i need to level a spell, i need to know how many of what i have i need to dump in, or, if I don't have
// enough, give me the optimal. for instance, the highest guaranteed drop is fragment or mote of major potential."
// The plan is the Mote calculator's own (moteMix.ts), with the points of the committed item data.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { GRADE_COUNT, MOTE_GRADES, moteTable, type MoteTable } from '../src/shared/moteCalc'
import { mixPlan, type MixHeld } from '../src/shared/moteMix'
import { moteDownText } from '../src/shared/spellMoteDown'
import { rankMotesWords, spellMotePlan, spellMotesText, spellMotesWords, SURE_TOP_GRADE } from '../src/shared/spellMotes'
import { motesBetween } from '../src/shared/spellUpgradePlan'

const items = (JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'main', 'data', 'items.json'), 'utf8')) as { items: Record<string, { stats?: { flags?: string[] } }> }).items
const TABLE = moteTable((name) => items[name.toLowerCase()]?.stats?.flags) as MoteTable
const pile = (o: Record<number, number>): number[] => Array.from({ length: GRADE_COUNT }, (_, g) => o[g] ?? 0)
const hold = (m: Record<number, number> = {}, f: Record<number, number> = {}): MixHeld => ({ m: pile(m), f: pile(f) })
const [PLAIN, MAJOR, GREATER] = [3, 4, 5]
const words = (held: MixHeld | null, from: number, to: number): string => spellMotesText(spellMotePlan({ table: TABLE, held }, from, to))

test('a spell takes the same ten grades as an item at its own points: a Major mote is 16 on a spell, 5 on an item', () => {
  assert.equal(TABLE.m[MAJOR].spell, 16)
  assert.equal(TABLE.m[MAJOR].item, 5)
  assert.equal(TABLE.f[MAJOR].spell, 32)
  assert.equal(MOTE_GRADES[SURE_TOP_GRADE], 'Major', 'the highest grade the app sends a player for')
})

test('enough held: it says which of the player\'s own go in, never points', () => {
  // +4 on Maniacal Strength from base: 15 points. One Major mote (16) covers it; the Plain and the Greater are kept.
  assert.equal(words(hold({ [PLAIN]: 1, [MAJOR]: 10, [GREATER]: 1 }), 0, 4), 'use 1 Major mote you hold')
  // The calculator's plan, word for word: the same pieces.
  const plan = mixPlan(TABLE, { item: false, cur: 0, x: 0, want: 4, fam: 'm' }, hold({ [PLAIN]: 1, [MAJOR]: 10, [GREATER]: 1 }))
  assert.deepEqual(spellMotePlan({ table: TABLE, held: hold({ [PLAIN]: 1, [MAJOR]: 10, [GREATER]: 1 }) }, 0, 4).spent, plan.spent)
  assert.equal(plan.short, 0)
})

test('motes and fragments are spent together, the small ones first', () => {
  // +8 from base is 255 points: 10 Major motes are 160, 3 Major fragments 96.
  const text = words(hold({ [MAJOR]: 10 }, { [MAJOR]: 3 }), 0, 8)
  assert.equal(text, 'use 10 Major motes and 3 Major fragments you hold')
})

test('not enough held: their own, then what to get in Major or smaller, never a rare grade', () => {
  // The owner's Talisman of the Raptor: +8 from base, 255 points, holding 10 Major motes, 1 Plain and 1 Greater (204).
  const p = spellMotePlan({ table: TABLE, held: hold({ [PLAIN]: 1, [MAJOR]: 10, [GREATER]: 1 }) }, 0, 8)
  assert.equal(p.points, motesBetween(0, 8))
  assert.equal(p.short, 255 - (8 + 160 + 32))
  assert.ok(p.get !== null && p.get.m.grade <= SURE_TOP_GRADE && p.get.f.grade <= SURE_TOP_GRADE)
  assert.equal(spellMotesText(p), 'use 1 Plain mote, 10 Major motes and 1 Greater mote you hold, then get 4 Major motes or 2 Major fragments')
})

test('nothing read or nothing held: what to get, in Major motes or fragments', () => {
  assert.equal(words(null, 0, 8), 'get 16 Major motes or 8 Major fragments')
  assert.equal(words(hold(), 0, 10), 'get 64 Major motes or 32 Major fragments')
  assert.equal(words(null, 0, 1), 'get 1 Infinitesimal mote or 1 Infinitesimal fragment', 'one point: the smallest does it')
})

test('one rank alone, for the list of every rank: what to get, their own not counted', () => {
  assert.equal(rankMotesWords({ table: TABLE, held: hold({ [MAJOR]: 99 }) }, 5, 16), '1 Major mote or 1 Plain fragment')
  assert.equal(rankMotesWords({ table: TABLE, held: null }, 10, 512), '32 Major motes or 16 Major fragments')
})

test('no table (the item data did not answer): the points, as before; no ranks to buy: nothing', () => {
  assert.equal(spellMotesWords(null, 0, 4, 15), '15 mote points')
  assert.equal(spellMotesWords(null, 0, 1, 1), '1 mote point')
  assert.equal(words(hold(), 10, 11), '', 'XI takes no motes')
})

test('the "needs +N" line carries the motes', () => {
  const need = { rank: 4, level: 55, motes: 15, from: 0 }
  assert.equal(moteDownText(need, 55, words(hold({ [MAJOR]: 10 }), need.from, need.rank)), 'needs +4 to use at 55 · use 1 Major mote you hold')
  assert.equal(moteDownText(need, 55), 'needs +4 to use at 55 · 15 mote points')
})
