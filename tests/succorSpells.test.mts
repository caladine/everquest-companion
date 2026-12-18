// The spells that land you at the zone's succor point (fork #42 round 2): the table against the spell corpus, and who has one.

import test from 'node:test'
import assert from 'node:assert/strict'
import spellsJson from '../src/main/data/spells.json'
import { SAME_ZONE_EVAC, SUCCOR_SPELLS, succorSpellsFor } from '../src/shared/succorSpells'

interface Row { name: string; classes?: string; castTimeMs?: number; recastMs?: number; targetType?: string; effects?: string[] }
const ROWS = (spellsJson as unknown as { spells: Row[] }).spells

/** Levant's effect is "a specific location (See the travel guide)", not the succor point. */
const LEFT_OUT = new Set(['Levant'])

test('the table is every corpus spell that evacuates within the zone you stand in, with its class, level and times', () => {
  const found = ROWS.filter((r) => (r.effects ?? []).some((e) => SAME_ZONE_EVAC.test(e) || /in same zone/i.test(e))).map((r) => r.name)
  assert.deepEqual([...found].filter((n) => !LEFT_OUT.has(n)).sort(), SUCCOR_SPELLS.map((s) => s.name).sort())
  for (const s of SUCCOR_SPELLS) {
    const r = ROWS.find((x) => x.name === s.name)
    assert.ok(r, s.name)
    const m = /\b(Druid|Wizard)\b[^0-9]*Level\s*(\d+)/.exec(r.classes ?? '')
    assert.deepEqual([m?.[1] === 'Druid' ? 'DRU' : 'WIZ', Number(m?.[2]), r.castTimeMs, r.recastMs, !/self/i.test(r.targetType ?? '')], [s.cls, s.level, s.castMs, s.recastMs, s.group], s.name)
  }
})

test('the spellbook export decides when there is one, quickest cast first', () => {
  const book = { at: '2026-12-18T00:00:00Z', names: ['Lesser Succor', 'Egress', 'Gate'] }
  const r = succorSpellsFor({ book: book as never, classes: [], level: null })
  assert.deepEqual(r.spells.map((s) => s.name), ['Egress', 'Lesser Succor'])
  assert.equal(r.source.kind, 'book')
})

test('no export: the druid and wizard classes the log has seen, at the stated level', () => {
  assert.deepEqual(succorSpellsFor({ book: null, classes: ['WAR', 'DRU'], level: 55 }).spells.map((s) => s.name), ['Egress', 'Lesser Succor'])
  assert.deepEqual(succorSpellsFor({ book: null, classes: ['WIZ'], level: 20 }).spells.map((s) => s.name), ['Lesser Evacuate'])
  assert.deepEqual(succorSpellsFor({ book: null, classes: ['WIZ'], level: 17 }).spells, [])
  assert.deepEqual(succorSpellsFor({ book: null, classes: ['WAR', 'MNK', 'SHM'], level: 55 }).spells, [])
  assert.equal(succorSpellsFor({ book: null, classes: ['DRU'], level: null }).source.kind, 'none')
})
