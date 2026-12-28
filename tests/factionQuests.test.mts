// The FACTION-WORK JOIN behind the Factions tab (renderer/src/features/factions/factionQuests.ts):
// faction name → the quests that raise or lower it, projected from the committed quest catalog's
// receipt lines. Pure module, real catalog — the identities here are the tab's whole claim.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { repeatPlanOf } from '../src/renderer/src/features/factions/factionRepeatRank'
import { factionNameKey, parseFactionsDump } from '../src/shared/outputs/factions'
import { FACTION_ALIASES } from '../src/shared/quests/questFactionNames'
import { factionSquash } from '../src/shared/quests/questMarks'
import { readFileSync } from 'node:fs'
import { buildFactionWorkIndex, factionWorkFor, raisedKeysOf } from '../src/renderer/src/features/factions/factionQuests'
import { inEraQuests, questOutOfEra } from '../src/shared/questEra'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import type { QuestData, QuestEntry } from '../src/shared/types'

const CATALOG = (questsJson as QuestData).quests

test('the join splits raise from lower and sorts biggest known payout first', () => {
  const quests: QuestEntry[] = [
    {
      name: 'Small Favor',
      page: 'Small Favor',
      requiredItems: ['Bone Chips'],
      factions: [{ name: 'Kaladim Citizens', up: true, amount: 5 }]
    },
    {
      name: 'Big Favor',
      page: 'Big Favor',
      factions: [
        { name: 'Kaladim Citizens', up: true, amount: 25 },
        { name: 'Craknek Warriors', up: false, amount: -10 }
      ]
    },
    {
      name: 'Unpriced Favor',
      page: 'Unpriced Favor',
      factions: [{ name: 'Kaladim Citizens', up: true }]
    }
  ]
  const index = buildFactionWorkIndex(quests)
  const kaladim = factionWorkFor('kaladim citizens', index)
  assert.ok(kaladim)
  assert.deepEqual(
    kaladim.raise.map((q) => q.name),
    ['Big Favor', 'Small Favor', 'Unpriced Favor'],
    'numeric payouts first, biggest first, unknown last'
  )
  assert.deepEqual(kaladim.lower, [])
  assert.deepEqual(factionWorkFor('craknek warriors', index)?.lower.map((q) => q.name), ['Big Favor'])
  assert.deepEqual(kaladim.raise[1].items, ['Bone Chips'], 'turn-in items ride the ref')
})

test('the real catalog answers the questions the tab was built for', () => {
  const index = buildFactionWorkIndex(CATALOG)
  assert.ok(index.size > 150, `expected work for >150 factions, got ${String(index.size)}`)

  // The Bone Chips ask: something in Kaladim takes them, and the ref says who and where.
  const underfoot = factionWorkFor('clerics of underfoot', index)
  assert.ok(underfoot)
  const kaladimBones = underfoot.raise.find((q) => q.name === 'Bone Chips (Kaladim)')
  assert.ok(kaladimBones)
  assert.equal(kaladimBones.giver, 'Gunlok Jure')
  assert.equal(kaladimBones.startZone, 'North Kaladim')
  assert.deepEqual(kaladimBones.items, ['Bone Chips'])
  assert.equal(kaladimBones.amount, 10)

  // The Kerra Isle ask: the necklace quests that raise the island's regard. Rat Teeth and Gnomish
  // Toy used to answer it, but both pages now open `{{Unknown Era}}` over a `{{delete|…revamped…}}`
  // notice — retired quests the era rule keeps out of the work list (questEra.ts).
  const kerra = factionWorkFor('kerra isle', index)
  assert.ok(kerra)
  assert.ok(!kerra.raise.some((q) => q.name === 'Rat Teeth'), 'a retired Unknown Era page is not work')
  assert.ok(!kerra.raise.some((q) => q.name === 'Gnomish Toy'), 'a retired Unknown Era page is not work')

  // THE SILENT HOME-ZONE QUESTS: the wiki attributes 2 of Kerra Island's quests; the regen
  // necklace the user actually quested (This Means Warrr → Talisman of Kejaar Kerrath) is on a
  // page with no receipt line, and the home-zone inference is what surfaces it.
  //
  // THE WIKI CAUGHT UP ON THAT ONE (read by the 2026-10-10 delta run): the This Means Warrr page now
  // states `Kerra Isle +20`, so it rides the RAISE list with its amount and leaves the nearby list -
  // the rule asserted just below.
  //
  // ELEVEN MORE PAGES STATED IT ALL ALONG, UNLINKED (`Your faction standing with Kerra Isle has been
  // adjusted by 20.`): the parser reads a plain-text game line since 2026-11-20, so Fang Tooth (the
  // Fishbone Necklace) and the others ride the RAISE list too. The home-zone inference still
  // carries the island's silent quests; Shiny Rings is the one pinned now.
  assert.equal(kerra.homeZone, 'Kerra Island')
  const warrr = kerra.raise.find((q) => q.name === 'This Means Warrr')
  assert.ok(warrr, 'the regen necklace quest now states its Kerra Isle raise')
  assert.equal(warrr.amount, 20)
  assert.deepEqual(warrr.rewards, ['Talisman of Kejaar Kerrath'])
  assert.ok(!kerra.nearby.some((q) => q.name === 'This Means Warrr'), 'and so is no longer a nearby candidate')
  const fang = kerra.raise.find((q) => q.name === 'Fang Tooth (quest)')
  assert.ok(fang, 'a plain-text receipt line is a stated raise')
  assert.equal(fang.amount, 20)
  assert.deepEqual(fang.rewards, ['Fishbone Necklace'])
  assert.ok(!kerra.nearby.some((q) => q.name === 'Fang Tooth (quest)'))
  assert.ok(kerra.nearby.some((q) => q.name === 'Shiny Rings'), 'the silent Kerra Island quests ride the nearby list')
  // A quest with a stated faction effect is never ALSO a nearby candidate.
  assert.ok(!kerra.nearby.some((q) => q.name === 'Rat Teeth'))
})

test('a quest page that drops the dump spelling still attaches to the dump row', () => {
  const index = buildFactionWorkIndex([
    { name: 'Short Name', page: 'Short Name', factions: [{ name: 'Freeport Militia', up: true, amount: 10 }] },
    { name: 'Full Name', page: 'Full Name', factions: [{ name: 'The Freeport Militia', up: true, amount: 5 }] }
  ])
  const militia = factionWorkFor('The Freeport Militia', index)
  assert.deepEqual(militia?.raise.map((q) => q.name), ['Short Name', 'Full Name'])
  // The real catalog spells both factions both ways; every spelling lands on the dump's row.
  const real = buildFactionWorkIndex(CATALOG)
  for (const [short, dump] of [['Freeport Militia', 'The Freeport Militia'], ['Da Bashers', 'DaBashers']]) {
    const named = CATALOG.filter((q) => q.factions?.some((f) => f.name === short)).map((q) => q.name)
    const work = factionWorkFor(dump, real)
    const attached = [...(work?.raise ?? []), ...(work?.lower ?? [])].map((q) => q.name)
    assert.ok(named.length > 0 && named.every((n) => attached.includes(n)), short)
  }
})

test('an out-of-era quest is not offered as work; an in-era and an un-bannered one are', () => {
  const quests: QuestEntry[] = [
    {
      name: 'Dragon Scales Quest',
      page: 'Dragon Scales Quest',
      eraTag: 'Kunark',
      startZone: 'Firiona Vie',
      factions: [
        { name: 'Temple Of Sol Ro', up: true },
        { name: 'Shadowed Men', up: false }
      ]
    },
    {
      name: 'Classic Turn-in',
      page: 'Classic Turn-in',
      eraTag: 'Classic',
      startZone: 'Temple of Solusek Ro',
      factions: [{ name: 'Temple Of Sol Ro', up: true, amount: 10 }]
    },
    {
      name: 'Unbannered Turn-in',
      page: 'Unbannered Turn-in',
      startZone: 'Temple of Solusek Ro',
      factions: [{ name: 'Temple Of Sol Ro', up: true }]
    },
    // a silent Kunark quest in the home zone must not slip in as a nearby candidate either
    { name: 'Silent Kunark Quest', page: 'Silent Kunark Quest', eraTag: 'Kunark', startZone: 'Temple of Solusek Ro' },
    { name: 'Silent Classic Quest', page: 'Silent Classic Quest', startZone: 'Temple of Solusek Ro' }
  ]
  const index = buildFactionWorkIndex(quests, 'classic')
  const sol = factionWorkFor('Temple Of Sol Ro', index)
  assert.ok(sol)
  assert.deepEqual(sol.raise.map((q) => q.name), ['Classic Turn-in', 'Unbannered Turn-in'])
  assert.deepEqual(sol.nearby.map((q) => q.name), ['Silent Classic Quest'])
  assert.equal(factionWorkFor('Shadowed Men', index), undefined, 'its cost is not on record either')
  assert.equal(raisedKeysOf(quests.slice(0, 1), 'classic').size, 0, 'nor is it a win-back witness')

  // The same rule, read the day the server opens Kunark: the banner stops being a reason.
  assert.ok(factionWorkFor('Shadowed Men', buildFactionWorkIndex(quests, 'kunark')))

  // The predicate itself: out names a shipped-later expansion or a no-expansion token; silence is in.
  assert.equal(questOutOfEra({ eraTag: 'Kunark' }, 'classic'), true)
  assert.equal(questOutOfEra({ eraTag: 'Unknown' }, 'kunark'), true)
  assert.equal(questOutOfEra({ eraTag: 'Classic' }, 'classic'), false)
  assert.equal(questOutOfEra({}, 'classic'), false)
  assert.equal(inEraQuests(quests, 'classic').length, 3)
})

test('the real catalog no longer offers the Kunark Dragon Scales Quest for Temple Of Sol Ro', () => {
  const dragon = CATALOG.find((q) => q.page === 'Dragon Scales Quest')
  assert.equal(dragon?.eraTag, 'Kunark')
  assert.ok(dragon?.factions?.some((f) => f.name === 'Temple Of Sol Ro' && f.up), 'the page does quote the raise')
  const sol = factionWorkFor('Temple Of Sol Ro', buildFactionWorkIndex(CATALOG, 'classic'))
  const offered = [...(sol?.raise ?? []), ...(sol?.lower ?? []), ...(sol?.nearby ?? [])].map((q) => q.name)
  assert.ok(!offered.includes('Dragon Scales Quest'))
})

test("the wiki's spelling of a faction is the export's row: raises, costs, a repeat step, and what can win it back (2026-12-28)", () => {
  const spelled = (name: string, faction: string, up = true): QuestEntry => ({ name, page: name, factions: [{ name: faction, up, amount: up ? 5 : -5 }] })
  const quests = [
    spelled('Apostrophe', "King Ak'Anon"),
    spelled('Suffix', "King Ak'Anon (Faction)"),
    spelled('Own', 'King Ak`Anon'),
    spelled('Cost', 'KingAkAnon', false),
    spelled('Two Words', 'Opal Dark Briar'),
    spelled('Alias', 'Temple Of Sol Ro'),
    spelled('Other Guild', 'Miners Guild 249')
  ]
  const index = buildFactionWorkIndex(quests)
  const king = factionWorkFor('King Ak`Anon', index)
  assert.deepEqual(king?.raise.map((q) => q.name).sort(), ['Apostrophe', 'Own', 'Suffix'])
  assert.deepEqual(king?.lower.map((q) => q.name), ['Cost'])
  assert.deepEqual(factionWorkFor('Opal Darkbriar', index)?.raise.map((q) => q.name), ['Two Words'])
  assert.deepEqual(factionWorkFor('Temple of Solusek Ro', index)?.raise.map((q) => q.name), ['Alias'])
  assert.equal(factionWorkFor('Miners Guild 628', index), undefined, 'a number is part of the name')
  assert.ok(raisedKeysOf(quests).has(factionSquash('Opal Darkbriar')))
  // The row's own hit is found past spelling, so its plan counts it and not as a side effect.
  const loop: QuestEntry = {
    ...spelled('Loop', "King Ak'Anon"),
    repeatable: true,
    repeatStep: { giver: 'Someone', items: ['Gear'], count: 1, factions: [{ name: "King Ak'Anon", up: true, amount: 5 }] }
  }
  const ref = factionWorkFor('King Ak`Anon', buildFactionWorkIndex([loop]))?.raise[0]
  assert.ok(ref !== undefined)
  const plan = repeatPlanOf(ref, factionNameKey('King Ak`Anon'), () => 3)
  assert.deepEqual([plan?.gain, plan?.sides], [15, []])
})

test('no two factions of the export share a fold, and no in-catalog name joins two of them', () => {
  const dump = parseFactionsDump(readFileSync(new URL('./fixtures/Drywrought_oggok-WAR-Factions.txt', import.meta.url), 'utf8'))
  assert.ok(dump.length > 180)
  assert.equal(new Set(dump.map((r) => factionSquash(r.name))).size, dump.length)
  // The wiki's names, minus spelling, that fold together: only the committed aliases differ in letters.
  const letters = (n: string): string => factionNameKey(n).replace(/\s*\(faction\)$/, '').replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '')
  const groups = new Map<string, Set<string>>()
  for (const n of [...dump.map((r) => r.name), ...CATALOG.flatMap((q) => (q.factions ?? []).map((f) => f.name))]) {
    groups.set(factionSquash(n), (groups.get(factionSquash(n)) ?? new Set()).add(letters(n)))
  }
  const aliased = new Set(FACTION_ALIASES.map((a) => letters(a.from)))
  for (const [fold, said] of groups) assert.deepEqual([...said].filter((n) => n !== fold && !aliased.has(n)), [], fold)
})
