// The Buffs tab's spell icons (owner, 2026-12-21: "add the spell icons to the buffs page"): a buff is
// known by its name only, so its icon id is looked up by name in the level-unlock dataset the Spells
// tab already reads its icons from. src/shared/spellIconIndex.ts; the buff timer overlay's slim table
// (`buildSpellIconTable` in src/main/data/levelUnlocks.ts) is tested at the end.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EMPTY_SPELL_ICON_TABLE, spellIconIndex, spellIconLookup, spellIconTable } from '../src/shared/spellIconIndex'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import type { SpellResistTable } from '../src/shared/resistTypes'
import { spellCanonKey } from '../src/shared/spellKey'
import { buildLevelUnlocks, buildSpellIconTable, resetLevelUnlocksCache } from '../src/main/data/levelUnlocks'

const spell = (name: string, iconId?: number): UnlockSpell => ({ name, at: [], ...(iconId === undefined ? {} : { iconId }) })

test('a buff name finds its icon, folded the way the timer rows fold it', () => {
  const iconOf = spellIconIndex({ spells: [spell('Spirit of Wolf', 63), spell("Talisman of Tnarg", 120)] })
  assert.equal(iconOf('Spirit of Wolf'), 63)
  assert.equal(iconOf('spirit of wolf '), 63)
  assert.equal(iconOf('Talisman of Tnarg'), 120)
})

test('a ranked name falls back to the rank-less spell', () => {
  const iconOf = spellIconIndex({ spells: [spell('Stoicism', 40)] })
  assert.equal(iconOf('Stoicism IV'), 40)
})

test('an exact name wins over a rank-less match', () => {
  const iconOf = spellIconIndex({ spells: [spell('Stoicism', 40), spell('Stoicism IV', 41)] })
  assert.equal(iconOf('Stoicism IV'), 41)
})

test('no icon stated, or a name the dataset does not place: undefined (the empty box)', () => {
  const iconOf = spellIconIndex({ spells: [spell('Clarity')] })
  assert.equal(iconOf('Clarity'), undefined)
  assert.equal(iconOf('Elixir of Speed'), undefined)
})

test('a withdrawn spell answers too, after the live ones', () => {
  const iconOf = spellIconIndex({ spells: [spell('Shield', 5)], withdrawn: [spell('Shield', 9), spell('Old Ward', 77)] })
  assert.equal(iconOf('Shield'), 5)
  assert.equal(iconOf('Old Ward'), 77)
})

test("the Echo draws the Dirge's icon, which is its own in the client, until the dataset places it", () => {
  const dirge = spell("Denon's Desperate Dirge", 100)
  assert.equal(spellIconIndex({ spells: [dirge] })("Denon's Desperate Echo"), 100)
  assert.equal(spellIconIndex({ spells: [dirge, spell("Denon's Desperate Echo", 7)] })("Denon's Desperate Echo"), 7)
  assert.equal(spellIconIndex({ spells: [] })("Denon's Desperate Echo"), undefined)
})

// ---- THE SLIM TABLE (owner, 2026-12-21: "slimmer and smarter and more efficient for performance and
// space"). The buff timer overlay asks main for `spellIconTable` instead of the whole dataset and
// indexes it with `spellIconLookup`; both paths fold through one rule, so they must answer alike.

test('the slim table is two parallel arrays of icon rows only, and only rows that win a key', () => {
  const t = spellIconTable({
    spells: [spell('Shield', 5), spell('Clarity'), spell('Stoicism', 40), spell('Stoicism IV', 41), spell('Shield', 6)],
    withdrawn: [spell('Shield', 9), spell('Old Ward', 77)]
  })
  // Clarity has no icon; the second and third Shield win neither key; Stoicism IV wins its exact name.
  assert.deepEqual(t, { names: ['Shield', 'Stoicism', 'Stoicism IV', 'Old Ward'], ids: [5, 40, 41, 77] })
  assert.deepEqual(spellIconTable({ spells: [] }), EMPTY_SPELL_ICON_TABLE)
})

test('the lookup over the slim table answers as the index over the dataset, on the real catalog', () => {
  // A client table that gives every spell family an icon, and leaves every seventh without one, so
  // the real dataset is folded with icons the way a machine with the game installed folds it.
  const families = [...new Set([...buildLevelUnlocks().spells, ...(buildLevelUnlocks().withdrawn ?? [])].map((s) => spellCanonKey(s.name)))]
  const client: SpellResistTable = {}
  families.forEach((k, i) => {
    if (i % 7 !== 0) client[k] = { id: 1000 + i, axis: null, resistAdj: 0, icon: i % 500 }
  })
  try {
    const data = buildLevelUnlocks(client)
    const table = buildSpellIconTable(client)
    const all = [...data.spells, ...(data.withdrawn ?? [])]
    const withIcon = all.filter((s) => s.iconId !== undefined)
    assert.ok(withIcon.length > 500, `only ${String(withIcon.length)} rows carry an icon`)
    assert.equal(table.names.length, table.ids.length)
    assert.ok(table.names.length <= withIcon.length)
    const slim = spellIconLookup(table)
    const full = spellIconIndex(data)
    const asked = [...all.map((s) => s.name), ...all.map((s) => `${s.name} IV`), ...all.map((s) => ` ${s.name.toUpperCase()}`), 'Elixir of Speed', '']
    for (const name of asked) assert.equal(slim(name), full(name), name)
    // Built ONCE per dataset: the same table while the client table is the same one.
    assert.equal(buildSpellIconTable(client), table)
    // The size the overlay pulls, against the dataset it no longer pulls.
    const slimBytes = JSON.stringify(table).length
    const fullBytes = JSON.stringify(data).length
    console.log(`slim icon table: ${String(table.names.length)} rows, ${String(slimBytes)} bytes of JSON; level-unlock dataset ${String(fullBytes)} bytes`)
    assert.ok(slimBytes * 10 < fullBytes, `${String(slimBytes)} vs ${String(fullBytes)}`)
  } finally {
    resetLevelUnlocksCache()
  }
})
