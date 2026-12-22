// The slow alert's two sides (AGENTS.md, JOS-233; SLOW_LADDERS in src/shared/alertGroups.ts). The
// mob side reads `Your <X> spell has worn off of <mob>.`, which names the spell, so it takes the
// bard's two Largo's binding songs too. The on-you side reads sentences that name no spell, and a
// `where.spell` matcher tests the event's whole candidate list (alerts_rules.rs), so it may hold
// only families whose every candidate is a slow: Largo's `The strands fade away.` is also the wear-off
// of Lyssa's Solidarity of Vision, a beneficial bard buff, and stays off that side. The candidate
// sets are the spell file's own (`msgWearsOff`), as the parser resolves them.
//
// Run: `npm test`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ALERT_GROUPS } from '../src/shared/alertGroups.ts'

const SPELLS = (JSON.parse(readFileSync(new URL('../src/main/data/spells.json', import.meta.url), 'utf8')) as {
  spells: { name: string; msgWearsOff?: string }[]
}).spells

/** The spell names one on-you wear-off sentence resolves to. */
function candidates(sentence: string): string[] {
  return [...new Set(SPELLS.filter((s) => s.msgWearsOff === sentence).map((s) => s.name))]
}

/** The `where.spell` regex of one slow def, compiled as the engine reads a `/…/` spec. */
function spellMatcher(defId: string): RegExp {
  const def = ALERT_GROUPS.find((g) => g.id === 'slow')?.defs.find((d) => d.id === defId)
  assert.ok(def, defId)
  assert.equal(def.trigger.type, 'event')
  const spec = def.trigger.type === 'event' ? def.trigger.where?.spell : undefined
  assert.ok(typeof spec === 'string' && spec.startsWith('/') && spec.endsWith('/'), `${defId} spell spec`)
  return new RegExp(spec.slice(1, -1))
}

const MOB = spellMatcher('group:slow:mob')
const YOU = spellMatcher('group:slow:you')

test('the mob side fires on the two ladders and on both Largo\'s songs, at any rank', () => {
  // Owner log lines: `[Sat Aug 01 19:45:53 2026] Your Shiftless Deeds spell has worn off of Lady Vox.`,
  // `[Sun Jul 19 19:05:42 2026] Your Largo's Melodic Binding spell has worn off of a greater skeleton.`
  for (const name of ['Shiftless Deeds', 'Shiftless Deeds IV', 'Languid Pace', 'Turgur`s Insects', "Largo's Melodic Binding", "Largo's Assonant Binding"]) {
    assert.ok(MOB.test(name), name)
  }
  assert.ok(!MOB.test("Selo's Consonant Chain"), 'the wider binding line is unruled and stays out')
})

test('the on-you side holds only sentences whose every candidate is a slow', () => {
  // `[Sat Aug 01 19:33:05 2026] You feel less drowsy.` and `Your speed returns.`
  for (const sentence of ['You feel less drowsy.', 'Your speed returns.']) {
    const names = candidates(sentence)
    assert.ok(names.length > 0, sentence)
    for (const name of names) assert.ok(YOU.test(name), `${sentence} -> ${name}`)
  }
  // The haste sentence one word away never fires it.
  const haste = candidates('Your speed returns to normal.')
  assert.ok(haste.length > 0)
  for (const name of haste) assert.ok(!YOU.test(name), name)
})

test('Largo\'s songs are mob side only: on you their sentence is also a beneficial bard buff\'s', () => {
  const strands = candidates('The strands fade away.')
  assert.ok(strands.includes("Largo's Melodic Binding"), strands.join(', '))
  assert.ok(strands.includes("Lyssa's Solidarity of Vision"), strands.join(', '))
  for (const name of strands) assert.ok(!YOU.test(name), `on-you side must not answer ${name}`)
  assert.ok(!YOU.test("Largo's Melodic Binding") && !YOU.test("Largo's Assonant Binding"))
})
