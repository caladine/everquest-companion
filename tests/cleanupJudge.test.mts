// The Inventory tab's Cleanup (fork #59, shared/cleanup): what is safe to get rid of, over the app's own item, recipe and
// quest data with a made-up character. A false "safe" is the worst failure, so the named items here are the ones a
// first draft got wrong.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanupOf, itemNames, worldOf, type Hold, type Player } from './cleanupWorld.mts'
import { doneSince, readRules, withDone, withKey, withSkill } from '../src/shared/cleanup/choices'
import { pieceVerdict } from '../src/shared/cleanup/pieces'
import { proofOf } from '../src/shared/cleanup/proof'
import { REASONS, whyWords } from '../src/shared/cleanup/reasons'
import { cleanup, type CleanRow } from '../src/shared/cleanup/rows'
import { cleanSearch, cleanView } from '../src/shared/cleanup/view'
import { TRADESKILLS } from '../src/shared/tradeskills'
import type { CleanupPiece } from '../src/shared/cleanup/types'

const ALL_300 = Object.fromEntries(TRADESKILLS.map((t) => [t, 300]))
const NO_SHEETS: Player = { noSheets: true }
const rowsOf = (holds: readonly Hold[], p: Player = NO_SHEETS): readonly CleanRow[] => cleanupOf(holds, p).rows
const one = (holds: readonly Hold[], name: string, p: Player = NO_SHEETS): CleanRow => {
  const hit = rowsOf(holds, p).filter((r) => r.name === name)
  assert.equal(hit.length, 1, `${name}: ${String(hit.length)} rows`)
  return hit[0]
}
const said = (r: CleanRow): string => `${r.group} ${r.act}: ${r.why}`
const piece = (inBook: CleanupPiece['inBook'], tier?: number): CleanupPiece => ({ page: 'Indicolite Armor', book: 'Classic', inBook, ...(tier === undefined ? {} : { tier }) })
const answer = (r: CleanRow, q: string): string => proofOf(r, { place: (l) => l, rules: true }).filter((l) => l.q === q).flatMap((l) => [l.mark, ...l.a]).join(' | ')

test('the items a first draft called safe are never safe, whatever the tradeskill levels', () => {
  const c = cleanupOf([], { ...NO_SHEETS, skills: ALL_300 })
  for (const n of ['Efreeti Statuette', 'Platinum Disc', 'Box of Winds', 'Djinni Aura', 'Large Opal', 'Sphinx Hide', 'Wind Rune Azia', 'Imbrued Platemail Boots', 'Shadow Rage Leggings', 'A Bone Key', 'Manastone', 'Fishing Pole', "Aglthin's Fishing Pole"]) {
    assert.notEqual(c.ask(n).group, 'safe', `${n}: ${said(c.ask(n))}`)
  }
})

test('a raid drop is a Check first, named with its dropper', () => {
  const r = one([{ name: 'Efreeti Statuette' }], 'Efreeti Statuette')
  assert.equal(said(r), 'check check: Raid drop')
  assert.match(answer(r, 'Source'), /ask \| Raid drop: .+/)
})

test('a tradeskill material: not known, still raises you, all trivial, not yours', () => {
  const hold = [{ name: 'Unicorn Meat', count: 17 }]
  assert.equal(said(one(hold, 'Unicorn Meat')), 'check check: Baking level not known')
  assert.equal(one(hold, 'Unicorn Meat', { ...NO_SHEETS, skills: { Baking: 20 } }).group, 'use')
  assert.equal(said(one(hold, 'Unicorn Meat', { ...NO_SHEETS, skills: { Baking: 163 } })), 'safe either: Only trivial recipes')
  assert.equal(said(one(hold, 'Unicorn Meat', { ...NO_SHEETS, rules: { skills: new Map([['Baking', 'no']]) } })), 'safe either: Not your tradeskill')
  assert.equal(one(hold, 'Unicorn Meat', { ...NO_SHEETS, skills: { Baking: 163 }, rules: { trade: true } }).group, 'use')
})

test('a material is judged by its whole chain: Spider Silk and Block of Skyiron are not done with their first recipe', () => {
  for (const name of ['Spider Silk', 'Block of Skyiron']) assert.notEqual(one([{ name }], name, { ...NO_SHEETS, skills: { Tailoring: 60, Blacksmithing: 60 } }).group, 'safe', name)
  assert.match(answer(one([{ name: 'Spider Silk' }], 'Spider Silk', { ...NO_SHEETS, skills: { Tailoring: 60, Blacksmithing: 60 } }), 'Tradeskills'), /still raises you/)
})

test("another class's quest item is safe, and not once that class is kept for", () => {
  assert.equal(said(one([{ name: 'Holy Symbol of Zek' }], 'Holy Symbol of Zek')), 'safe either: Not your class')
  assert.notEqual(one([{ name: 'Holy Symbol of Zek' }], 'Holy Symbol of Zek', { ...NO_SHEETS, rules: { classes: ['WIZ'] } }).group, 'safe')
  assert.notEqual(one([{ name: 'Holy Symbol of Zek' }], 'Holy Symbol of Zek', { ...NO_SHEETS, classes: [] }).group, 'safe')
})

test('an epic item of any class is never safe', () => {
  for (const p of [NO_SHEETS, { ...NO_SHEETS, classes: ['WIZ' as const] }]) assert.equal(one([{ name: 'Celestial Fists' }], 'Celestial Fists', p).group === 'safe', false)
  const c = cleanupOf([], { ...NO_SHEETS, skills: ALL_300, classes: ['WIZ'] })
  assert.match(said(c.ask('Red Scabbard')), /^check check: (?:Epic item|Raid drop)/)
})

test('a quest done is safe, a set or a repeatable one asks, and one not done can be kept by a setting', () => {
  const hold = [{ name: 'Rat Foot' }]
  const keep = one(hold, 'Rat Foot')
  assert.equal(keep.group, 'use', said(keep))
  const done = one(hold, 'Rat Foot', { ...NO_SHEETS, doneQuests: ["Rat's Foot Necklace Quest"] })
  assert.equal(said(done), 'safe either: Quest done')
  assert.match(answer(done, 'Quests'), /clear \| Rat's Foot Necklace Quest: done/)
  const worn = [...hold, { name: 'Klandicar\'s Talisman', lane: 'worn' }]
  assert.equal(one(worn, 'Rat Foot').why, 'Reward beaten')
  assert.equal(one(worn, 'Rat Foot', { ...NO_SHEETS, rules: { quests: true } }).group, 'use')
  assert.equal(one([{ name: 'Rat Foot' }, { name: "Rat's Foot Necklace", lane: 'bank' }], 'Rat Foot').why, 'You have the reward')
})

const TALISMAN = { name: "Klandicar's Talisman", lane: 'worn' }

test('gear is safe only when what stays beats it in every number, both as levelled and at +0', () => {
  assert.equal(said(one([TALISMAN, { name: 'Black Iron Medallion' }], 'Black Iron Medallion')), "safe either: Beaten by Klandicar's Talisman")
  assert.equal(one([{ name: 'Black Iron Medallion' }], 'Black Iron Medallion').why, 'Best at one number')
  assert.equal(one([{ name: 'Black Iron Medallion' }], 'Black Iron Medallion').group, 'check')
  // a ring needs two better rings
  const ring = { name: 'Ring of Slime' }
  const better = { name: 'Ring of Superiority', lane: 'worn' }
  const p: Player = { ...NO_SHEETS, classes: ['WIZ'] }
  assert.equal(one([ring, better], 'Ring of Slime', p).group, 'check')
  assert.equal(one([ring, better, { name: "Dragon's Eye Sage Ring", lane: 'worn' }], 'Ring of Slime', p).group, 'safe')
})

test('a weapon is beaten only by one of its own skill: the player may be raising that skill', () => {
  const p: Player = { ...NO_SHEETS, classes: ['WAR'] }
  const sword = { name: 'Blackened Iron Bastard Sword' }
  assert.equal(one([sword, { name: "Palladius' Axe of Slaughter", lane: 'worn' }], sword.name, p).group, 'safe', 'both 2H Slashing')
  assert.equal(one([sword, { name: 'Shovel of the Harvest', lane: 'worn' }], sword.name, p).group, 'check', '2H Blunt, better in every number')
})

test('two items that beat each other never both go, and nothing leans on an item that goes itself', () => {
  const c = rowsOf([{ name: 'Black Iron Medallion' }, { name: 'Electrum Star Amulet' }, { name: 'Laoch Meditation Beads' }, TALISMAN])
  assert.ok(c.every((r) => r.group !== 'safe' || r.why === "Beaten by Klandicar's Talisman" || r.why.startsWith('Beaten by Laoch')), c.map(said).join('\n'))
  for (const r of c) for (const y of r.facts.look?.gear.by ?? []) assert.notEqual(c.find((o) => o.name === y.base)?.group, 'safe', `${r.name} leans on ${y.base}`)
})

test('an item marked Junk, Excluded, or only maybe wearable does not stand in for another', () => {
  const pair = (h: Partial<Hold>): Hold[] => [{ name: "Klandicar's Talisman", lane: 'bank', ...h }, { name: 'Black Iron Medallion' }]
  assert.equal(one(pair({}), 'Black Iron Medallion').group, 'safe')
  assert.equal(one(pair({ mark: 'junk' }), 'Black Iron Medallion').group, 'check')
  assert.equal(one(pair({}), 'Black Iron Medallion', { ...NO_SHEETS, excluded: ["Klandicar's Talisman"] }).group, 'check')
})

test('gear raised to +4 or more is never safe', () => {
  assert.equal(said(one([{ ...TALISMAN, name: "Klandicar's Talisman +5" }, { name: 'Black Iron Medallion +4' }], 'Black Iron Medallion +4')), 'check check: You raised it to +4')
  assert.equal(one([{ ...TALISMAN, name: "Klandicar's Talisman +5" }, { name: 'Black Iron Medallion +3' }], 'Black Iron Medallion +3').group, 'safe')
})

test('what the player said keeps an item: Keep at every +N, a loadout, a lock, a plan, the wish list', () => {
  const holds: Hold[] = [TALISMAN, { name: 'Black Iron Medallion' }, { name: 'Black Iron Medallion +2', lane: 'bank' }]
  const kept = rowsOf(holds, { ...NO_SHEETS, kept: ['Black Iron Medallion'] }).filter((r) => r.base === 'Black Iron Medallion')
  assert.deepEqual(kept.map((r) => r.group), ['use', 'use'])
  for (const p of [{ locked: ['Black Iron Medallion'] }, { planned: ['Black Iron Medallion'] }, { wished: ['Black Iron Medallion'] }]) {
    assert.ok(rowsOf(holds, { ...NO_SHEETS, ...p }).every((r) => r.base !== 'Black Iron Medallion' || r.group !== 'safe'), JSON.stringify(p))
  }
  assert.ok(rowsOf([TALISMAN, { name: 'Black Iron Medallion', loadout: 'Fear raid' }]).some((r) => r.why === 'In your loadout Fear raid'))
})

test('an item with an exaltation nothing else gives is saved first, and a lower one than you have is not', () => {
  const holds = (worn: string): Hold[] => [{ name: worn, lane: 'worn' }, { name: 'Belt of the Great Turtle' }]
  const p: Player = { ...NO_SHEETS, classes: ['WAR'] }
  const save = one(holds('Feeliux`s Cord of Velocity'), 'Belt of the Great Turtle', p)
  assert.match(said(save), /Aura of Battle/)
  assert.notEqual(save.group, 'safe')
  assert.equal(one([...holds('Feeliux`s Cord of Velocity'), { name: 'Belt of Dwarf Slaying', lane: 'worn' }], 'Belt of the Great Turtle', p).group, 'safe')
})

test('spares of a staying item are merged in, and the proof says what they add', () => {
  const rows = rowsOf([{ ...TALISMAN, name: "Klandicar's Talisman +4" }, { name: "Klandicar's Talisman", lane: 'hoard' }])
  const up = rows.find((r) => r.act === 'upgrade')
  assert.ok(up !== undefined)
  assert.equal(up.why, '1 spare for your +4')
  assert.equal(up.levels, '+4 +0')
  assert.deepEqual([...up.lanes], [['hoard', 1]])
  assert.equal(answer(up, 'Merging'), 'info | Adds 1 point of 16')
  assert.match(answer(up, 'Motes'), /and smaller only raise the lower copy/)
  assert.equal(rowsOf([{ ...TALISMAN, name: "Klandicar's Talisman +11" }, { name: "Klandicar's Talisman" }]).find((r) => r.name === "Klandicar's Talisman" && r.group === 'check')?.why, '1 spare of a +11')
})

test('Indicolite Boots: only in the hoard, collect; twice, merge then collect; in both, combine; the lower at the cap, safe', () => {
  const hoard = { name: 'Indicolite Boots', lane: 'hoard' }
  const p = (x: CleanupPiece): Player => ({ ...NO_SHEETS, pieces: { 'Indicolite Boots': x } })
  assert.equal(said(one([hoard], 'Indicolite Boots', p(piece('no')))), 'free collect: Not in your collection')
  assert.match(answer(one([hoard], 'Indicolite Boots', p(piece('no'))), 'How'), /drag it into the collection window/)
  assert.equal(said(one([hoard, { name: 'Indicolite Boots +1' }], 'Indicolite Boots', p(piece('no')))), 'free combine: 2 copies, then collect')
  assert.equal(said(one([hoard], 'Indicolite Boots', p(piece('yes', 3)))), 'free combine: Into the one in your collection')
  assert.match(answer(one([hoard], 'Indicolite Boots', p(piece('yes', 3))), 'How'), /drag it into the collection window/)
  assert.equal(said(one([hoard], 'Indicolite Boots', p(piece('maybe')))), 'check check: Check your collection')
  assert.equal(rowsOf([{ name: 'Indicolite Boots', lane: 'collection' }], p(piece('yes', 3))).length, 0)
  const capped = one([hoard], 'Indicolite Boots', p(piece('yes', 11)))
  assert.ok(capped.group === 'safe' || capped.act === 'save', said(capped))
  const high = one([{ name: 'Indicolite Boots +7' }], 'Indicolite Boots +7', p(piece('yes', 3)))
  assert.equal(said(high), 'free combine: Into the one in your collection', 'its points are added, so nothing is lost')
  assert.equal(pieceVerdict(piece('yes', 3), 1, false).code, 'pieceBoth')
})

test('an item that leads to a missing collection piece asks, and unread collection files make nothing safe', () => {
  const p: Player = { ...NO_SHEETS, pieces: { "Rat's Foot Necklace": piece('no') } }
  assert.equal(one([TALISMAN, { name: 'Rat Foot' }], 'Rat Foot', p).why, 'Leads to a collection piece')
  assert.equal(one([TALISMAN, { name: 'Black Iron Medallion' }], 'Black Iron Medallion', { ...NO_SHEETS, piecesKnown: false }).why, 'Collections not read')
})

test('the standing keeps: raid drops, an expansion, a zone, an exaltation; a gap in the data asks', () => {
  const holds: Hold[] = [{ name: 'Efreeti Statuette' }]
  assert.equal(one(holds, 'Efreeti Statuette', { ...NO_SHEETS, rules: { raid: true } }).why, 'You keep raid drops')
  assert.equal(one(holds, 'Efreeti Statuette', { ...NO_SHEETS, rules: { zones: new Set(['plane of sky']) } }).why, 'You keep items from Plane of Sky')
  const medal: Hold[] = [TALISMAN, { name: 'Black Iron Medallion' }]
  const zoned = one(medal, 'Black Iron Medallion', { ...NO_SHEETS, rules: { zones: new Set(['plane of sky']) } })
  const open = worldOf(medal, NO_SHEETS).factsOf('Black Iron Medallion')?.cleanup?.zonesOpen === true
  assert.equal(zoned.why, open ? 'Drop zone not known' : "Beaten by Klandicar's Talisman")
  assert.equal(one([{ name: 'Belt of the Great Turtle' }], 'Belt of the Great Turtle', { ...NO_SHEETS, rules: { effects: new Set(['aura of battle']) } }).why, 'You keep Aura of Battle')
})

test('no use found and an unknown item ask first; a mote and a bag have a use', () => {
  assert.equal(one([{ name: 'Nothing The App Knows' }], 'Nothing The App Knows').why, 'Not known to the app')
  assert.equal(one([{ name: 'Mote of Major Potential', count: 3 }], 'Mote of Major Potential').group, 'use')
  assert.equal(cleanupOf([], NO_SHEETS).ask('Backpack').group, 'use')
})

test('a scroll: in your spellbook is safe, not in it has a use, no spellbook read asks', () => {
  const name = 'Spell: Bravery'
  const p = (known: boolean | null): Player => ({ ...NO_SHEETS, spells: { Bravery: { classes: ['CLR'], known } } })
  assert.equal(one([{ name }], name, p(true)).why, 'In your spellbook')
  assert.equal(one([{ name }], name, p(false)).why, 'Not in your spellbook')
  assert.equal(one([{ name }], name, p(null)).group, 'check')
})

test('a loose exaltation is safe only when one in use is at least as high', () => {
  const p: Player = { ...NO_SHEETS, classes: ['WAR'] }
  const loose = { name: 'Belt of the Great Turtle (Exaltation)' }
  assert.equal(rowsOf([loose], p)[0].why, 'Your best Aura of Battle')
  assert.equal(said(rowsOf([loose, { name: 'Belt of Dwarf Slaying', lane: 'worn' }], p)[0]), 'safe either: Have Aura of Battle')
  assert.equal(rowsOf([{ ...loose, count: 2 }], p)[0].why, 'Same exaltation twice')
})

test('stacks and the depot: only for what stays, and the depot only where it already holds the item', () => {
  const split: Hold[] = [{ name: 'Unicorn Meat', count: 20 }, { name: 'Unicorn Meat', count: 7 }, { name: 'Unicorn Meat', count: 6 }]
  const use: Player = { ...NO_SHEETS, skills: { Baking: 20 } }
  const carry = rowsOf(split.map((h) => h), use)[0]
  assert.ok(carry.act === 'combine' || carry.act === 'keep', said(carry))
  assert.equal(rowsOf([...split, { name: 'Unicorn Meat', lane: 'depot', count: 4 }], use).find((r) => r.lanes.has('bags'))?.act, 'move')
  assert.equal(rowsOf(split, { ...NO_SHEETS, skills: { Baking: 163 } })[0].group, 'safe')
})

test('what a Best in slot sheet over the held gear uses has a use', () => {
  const holds: Hold[] = [{ name: 'Black Iron Medallion', lane: 'worn' }, { name: "Klandicar's Talisman" }]
  const r = one(holds, "Klandicar's Talisman", { classes: ['WAR'], worn: new Map([['NECK', 'Black Iron Medallion']]) as never })
  assert.equal(said(r), 'use wear: Beats Black Iron Medallion')
})

test('the view: place, action and done filters, the counts, and the search', () => {
  const { rows } = cleanup(worldOf([TALISMAN, { name: 'Black Iron Medallion' }, { name: 'Holy Symbol of Zek', lane: 'bank' }, { name: 'Efreeti Statuette' }], NO_SHEETS))
  const base = { place: 'bags' as const, kind: null, act: null, done: new Set<string>() }
  const v = cleanView(rows, base)
  assert.deepEqual([v.groups.safe.length, v.safeIn.get('bank'), v.safeIn.get('all')], [1, 1, 2])
  assert.deepEqual(v.checks.map((c) => c.id), ['raid'])
  const done = cleanView(rows, { ...base, done: new Set([v.groups.safe[0].id]) })
  assert.deepEqual([done.safeHere.left, done.safeHere.done, done.done.length], [0, 1, 1])
  assert.equal(cleanView(rows, { ...base, act: 'destroy' }).act, null, 'an action no row asks for filters nothing')
  assert.equal(cleanSearch(rows, 'zek')[0].name, 'Holy Symbol of Zek')
})

test('settings and Done as stored: read back, one level a skill, Done gone with a newer export', () => {
  let keys = withSkill([], 'Jewelcrafting', 240)
  keys = withSkill(keys, 'Jewelcrafting', 'no')
  for (const k of ['keep:raid', 'era:kunark', 'zone:Plane of Hate', 'class:PAL', 'effect:burning affliction']) keys = withKey(keys, k)
  const r = readRules(new Set(keys))
  assert.deepEqual([[...r.skills], r.raid, [...r.eras], [...r.zones], [...r.classes], [...r.effects]], [[['Jewelcrafting', 'no']], true, ['kunark'], ['plane of hate'], ['PAL'], ['burning affliction']])
  keys = withDone(keys, '2026-01-01T00:00:00Z', 'bags|rat foot')
  assert.ok(doneSince(keys, '2026-01-01T00:00:00Z').has('bags|rat foot'))
  assert.equal(doneSince(keys, '2026-01-02T00:00:00Z').size, 0)
  keys = withDone(keys, '2026-01-02T00:00:00Z', 'bags|a doll')
  assert.equal(keys.filter((k) => k.startsWith('done:')).length, 1)
})

test('gear the wiki ties to a quest asks when no known quest takes it; a quest that only gives it settles nothing', () => {
  const worn = { name: 'Indicolite Breastplate +10', lane: 'worn' }
  const tunic = one([worn, { name: 'Crescent Gi', lane: 'bank' }, { name: 'Torn Cloth Tunic* +3' }], 'Torn Cloth Tunic* +3')
  assert.equal(said(tunic), 'check check: For an unknown quest')
  assert.match(answer(tunic, 'Quests'), /^ask \| Flagged as a quest item, no known quest takes it \| Guild Summons - Order of the Silent Fist: only gives it$/)
})

test('beaten gear a quest takes says what became of the quest too', () => {
  const c = cleanupOf([{ name: "Klandicar's Talisman", lane: 'worn' }], { ...NO_SHEETS, skills: ALL_300 })
  const used = itemNames.map((n) => c.ask(n)).filter((r) => r.verdict.code === 'beaten' && (r.facts.look?.purposes.length ?? 0) > 0)
  assert.ok(used.length > 0)
  for (const r of used) assert.notEqual(r.verdict.also, undefined, r.name)
  assert.equal(whyWords({ code: 'beaten', x: 'X', also: 'otherClass' }), 'Beaten by X, quest not for your class')
})

test('every reason fills its words', () => {
  for (const code of Object.keys(REASONS) as (keyof typeof REASONS)[]) assert.doesNotMatch(whyWords({ code, x: 'X', n: 1 }), /[{}]/, code)
})
