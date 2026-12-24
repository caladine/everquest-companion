// Queue item 7, U1 (owner 2026-12-22: "Queue it all and do it all"): the mez or root and calm ending warnings
// (main/alertCcEndingSeed.ts), on the debuffs overlay's own rows. The engine's arming is pinned by the cargo
// `alerts_early` and `alerts` unit tests; this file is the seeds and that the calm roster agrees with spells.json.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CALM_SPELLS, CALM_SPELLS_MOB } from '../src/shared/alertGroups.ts'
import { alertBannerText } from '../src/shared/alertBanner.ts'
import { CALM_ENDING_ALERT_ID, CC_ENDING_ALERT_ID, CC_ENDING_WARN_SEC, seedCcEndingAlertsOnce, withCcEndingAlerts } from '../src/main/alertCcEndingSeed.ts'
import type { AlertDef } from '../src/shared/types.ts'

const SPELLS = (JSON.parse(readFileSync(new URL('../src/main/data/spells.json', import.meta.url), 'utf8')) as { spells: { name: string; durationMs?: number | null; msgCastOnOther?: string }[] }).spells

const copySeed = (seeds: readonly AlertDef[]): AlertDef[] => seeds.map((a) => ({ ...a }))
const memStore = (): Parameters<typeof seedCcEndingAlertsOnce>[1] => {
  const data: Record<string, unknown> = {}
  return { get: (k: string) => data[k], set: (k: string, v: unknown) => { data[k] = v } } as unknown as Parameters<typeof seedCcEndingAlertsOnce>[1]
}

test('CALM_SPELLS is the spell file: the calm sentences, with a duration', () => {
  const calm = new Set(['Someone looks less aggressive.', 'Someone calms down.', 'Someone looks friendly.'])
  const derived = SPELLS.filter((s) => calm.has(s.msgCastOnOther ?? '') && (s.durationMs ?? 0) > 0).map((s) => s.name)
  assert.deepEqual([...new Set(derived)].sort(), [...CALM_SPELLS].sort())
  const re = new RegExp(CALM_SPELLS_MOB.slice(1, -1))
  for (const name of ['Pacify', 'Soothe', 'Calm', 'Lull II', 'Wake of Tranquility']) assert.ok(re.test(name), name)
  assert.ok(!re.test('Calming Breeze'), 'a name that only starts like one')
})

test('the mez or root and calm ending warnings are seeded once, off, silent, early by the same seconds, per mob', () => {
  const store = memStore()
  const defs = seedCcEndingAlertsOnce([], store, copySeed)
  assert.deepEqual(defs.map((d) => d.id), [CC_ENDING_ALERT_ID, CALM_ENDING_ALERT_ID])
  for (const d of defs) {
    assert.equal(d.enabled, false, d.id)
    assert.equal(d.volume, 0, d.id)
    assert.equal(d.earlyWarnSec, CC_ENDING_WARN_SEC, d.id)
    assert.equal(d.cooldownScope, 'target', d.id)
    assert.match(d.bannerText ?? '', /\{target\}/, 'the banner names the mob')
  }
  assert.deepEqual(defs[0].trigger, { type: 'event', kind: 'cc', where: { refresh: 'true' } })
  assert.deepEqual(defs[1].trigger, { type: 'event', kind: 'buffFade', where: { spell: CALM_SPELLS_MOB } })
  assert.equal(alertBannerText(defs[0], { target: 'a froglok ton knight' }), 'Mez or root on a froglok ton knight ends')
  assert.deepEqual(seedCcEndingAlertsOnce([], store, copySeed), [])
  assert.equal(withCcEndingAlerts(defs.slice(0, 1), undefined, copySeed).length, 2, 'Reset adds the missing one')
})
