// The additions layer (fork issue #45): spells the game has and the wiki has no page for.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { applySpellAdditions, SPELL_ADDITIONS } from '../src/main/data/spellAdditions.ts'
import { loadSpellDb, spellAdditionsReport } from '../src/main/data/spellDb.ts'
import spellsJson from '../src/main/data/spells.json' with { type: 'json' }
import type { SpellEntry } from '../src/shared/types.ts'

const RAW = (spellsJson as { spells: SpellEntry[] }).spells

test('every addition is still missing from the scrape (delete one the wiki now carries)', () => {
  for (const a of SPELL_ADDITIONS) {
    assert.ok(!RAW.some((s) => s.name === a.row.name), `${a.row.name}: the scrape has it now, delete the addition`)
    assert.match(a.verified, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(a.source.length > 0)
  }
  const report = spellAdditionsReport() ?? (loadSpellDb(), spellAdditionsReport())
  assert.deepEqual(report?.superseded, [])
  assert.equal(report?.added, SPELL_ADDITIONS.length)
})

test('a scraped row of the same name wins over the addition', () => {
  const scraped = { ...SPELL_ADDITIONS[0].row, durationMs: 1 }
  const { spells, report } = applySpellAdditions([scraped])
  assert.equal(spells.length, SPELL_ADDITIONS.length)
  assert.equal(spells[0].durationMs, 1)
  assert.deepEqual(report.superseded, [scraped.name])
})

test('Frenzied Burnout I is in the loaded catalog, its landing resolvable', () => {
  const db = loadSpellDb()
  const row = db.spells.find((s) => s.name === 'Frenzied Burnout I')
  assert.ok(row, 'the addition reaches the loaded catalog')
  assert.equal(row.durationMs, 66000)
  assert.ok(
    [...db.castOnOtherSuffix.values()].some((c) => c.some((s) => s.name === 'Frenzied Burnout I')),
    'its cast-on-other landing is in the suffix table'
  )
})

test("Denon's Desperate Echo is a 12 second debuff that no line lands and no class scribes", () => {
  const db = loadSpellDb()
  const row = db.spells.find((s) => s.name === "Denon's Desperate Echo")
  assert.equal(row?.durationMs, 12_000)
  assert.equal(row.spellType, 'Detrimental')
  assert.equal(row.classes, undefined)
  assert.ok(![...db.castOnOtherSuffix.values()].some((c) => c.some((s) => s.name === row.name)))
  // the Dirge's own page is what says it is applied every time
  const dirge = db.spells.find((s) => s.name === "Denon's Desperate Dirge")
  assert.ok(dirge?.effects?.includes("100% chance · Denon's Desperate Echo"))
})

test("the engine's sidecar carries the same rows", () => {
  const sidecar = JSON.parse(readFileSync('engine/crates/eqlog/data/spell-overlay.json', 'utf8')) as {
    additions: SpellEntry[]
  }
  assert.deepEqual(
    sidecar.additions,
    SPELL_ADDITIONS.map((a) => a.row),
    'run npm run gen:engine-spell-overlay'
  )
})
