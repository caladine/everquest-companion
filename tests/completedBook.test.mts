// "Complete" is the dump's C OR the log's line (shared/achievementLog.ts): every reader of the dump's tree takes
// the overlaid one, and a Slayer counter the log completed is no longer open.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { withoutLoggedCounters } from '../src/shared/achievementLog.ts'
import type { SlayerRecord } from '../src/shared/outputs/slayer.ts'

const record = {
  counters: [{ achievement: 'Kill Gnolls.' }, { achievement: 'Kill Orcs' }],
  goals: []
} as unknown as SlayerRecord

test('a counter the log completed is dropped; otherwise the same record', () => {
  assert.equal(withoutLoggedCounters(record, null), record)
  assert.equal(withoutLoggedCounters(record, [{ ts: 1, name: 'Kill Rats' }]), record)
  assert.deepEqual(withoutLoggedCounters(record, [{ ts: 1, name: 'kill gnolls' }]).counters.map((c) => c.achievement), ['Kill Orcs'])
})

test('the dump-fed surfaces read the log with the dump', () => {
  const src = (p: string): string => readFileSync(new URL(`../src/renderer/src/features/${p}`, import.meta.url), 'utf8')
  for (const p of ['unlocks/useUnlocksController.ts', 'overview/useNeededHere.ts', 'achievements/useAchievementsController.ts']) {
    assert.match(src(p), /useCompletedBook\(\)/, p)
    assert.doesNotMatch(src(p), /useAchievementBook\(/, p)
  }
  assert.match(src('slayer/slayerData.ts'), /withoutLoggedCounters\(dumped, logged\)/)
})
