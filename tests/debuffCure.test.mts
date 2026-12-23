// Queue item 7, U2 (owner 2026-12-22: "Queue it all and do it all"): the debuff-on-you alert (shared/debuffCure.ts,
// its seed main/alertDebuffedSeed.ts). The engine's `debuffed` module folds the real lines
// (engine/crates/fold/tests/debuff_on_you.rs); this file is the words, the choices, who can cure, and that the cure
// table agrees with spells.json.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CURE_CLASSES,
  DEBUFFED_ALERT_BANNER,
  DEBUFF_ALERT_DEFAULTS,
  DEBUFF_FRESH_MS,
  cureCastersOf,
  curersOf,
  debuffAlertPrefsOf,
  debuffCaptures,
  debuffKey,
  debuffKindsOf,
  debuffWanted,
  debuffsDue,
  type CureCounter,
  type DebuffLanding
} from '../src/shared/debuffCure.ts'
import { APP_SIGNAL_CAPTURES, applyCaptures } from '../src/shared/alertCaptures.ts'
import { alertBannerText } from '../src/shared/alertBanner.ts'
import { scanSpellClasses } from '../src/shared/spellLevels.ts'
import { DEBUFFED_ALERT_ID, seedDebuffedAlertOnce, withDebuffedAlert } from '../src/main/alertDebuffedSeed.ts'
import type { AlertDef } from '../src/shared/types.ts'

interface Row {
  name: string
  classes?: string
  targetType?: string
  effects?: string[]
}
const SPELLS = (JSON.parse(readFileSync(new URL('../src/main/data/spells.json', import.meta.url), 'utf8')) as { spells: Row[] }).spells

// The landings as debuffed.rs writes them for the fixture lines its own tests fold.
const NOW = Date.UTC(2026, 9, 24, 1, 35, 46)
const POISONED: DebuffLanding = { seq: 31, ts: NOW, message: 'You have been poisoned.', candidates: ['Dark Poison', 'Weak Poison'], durationMs: 222_000, cures: ['poison'] }
const DROWSY: DebuffLanding = { seq: 40, ts: NOW, message: 'You feel drowsy.', candidates: ['Drowsy', 'Walking Sleep'], durationMs: 390_000, cures: ['disease'], effects: ['slow'] }
const ROOTED: DebuffLanding = { seq: 50, ts: NOW, message: 'Your feet adhere to the ground.', candidates: ['Fetter', 'Root'], durationMs: 180_000, effects: ['root'] }
const VULNERABLE: DebuffLanding = { seq: 60, ts: NOW, message: 'You feel somewhat vulnerable.', spell: 'Malaise', durationMs: 660_000 }

test('CURE_CLASSES is the spell file: each class with a spell that strips the counter, at its lowest level', () => {
  const derived: Record<CureCounter, Record<string, number>> = { poison: {}, disease: {}, curse: {} }
  const cure = /^(?:Decrease (Poison|Disease|Curse) Counters? by|Cure (Poison|Disease|Curse):)/i
  const note = (counter: CureCounter, classes: string | undefined): void => {
    for (const { cls, level } of scanSpellClasses(classes).pairs) {
      const prior = derived[counter][cls]
      if (prior === undefined || level < prior) derived[counter][cls] = level
    }
  }
  for (const s of SPELLS.filter((r) => !/pet/i.test(r.targetType ?? ''))) {
    for (const m of (s.effects ?? []).map((e) => cure.exec(e))) {
      if (m !== null) note((m[1] ?? m[2]).toLowerCase() as CureCounter, s.classes)
    }
  }
  assert.deepEqual(derived, CURE_CLASSES)
})

test('a landing is its cures and effects, or other; the defaults tell all but other and under 18 s', () => {
  assert.deepEqual(debuffKindsOf(DROWSY), ['disease', 'slow'])
  assert.deepEqual(debuffKindsOf(ROOTED), ['root'])
  assert.deepEqual(debuffKindsOf(VULNERABLE), ['other'])
  assert.equal(debuffWanted(POISONED, DEBUFF_ALERT_DEFAULTS), true)
  assert.equal(debuffWanted(VULNERABLE, DEBUFF_ALERT_DEFAULTS), false, 'a resist debuff is off by default')
  assert.equal(debuffWanted({ ...POISONED, durationMs: 12_000 }, DEBUFF_ALERT_DEFAULTS), false, 'a short one is left out')
  assert.equal(debuffWanted(VULNERABLE, { kinds: ['other'], minSec: 0 }), true)
  assert.equal(debuffWanted(DROWSY, { kinds: ['slow'], minSec: 18 }), true, 'any of its kinds picked')
})

test('the stored choices are read back held to what they may be', () => {
  assert.deepEqual(debuffAlertPrefsOf(null), DEBUFF_ALERT_DEFAULTS)
  assert.deepEqual(debuffAlertPrefsOf('not json'), DEBUFF_ALERT_DEFAULTS)
  assert.deepEqual(debuffAlertPrefsOf('{"kinds":["slow","bogus"],"minSec":9999}'), { kinds: ['slow'], minSec: 600 })
  assert.deepEqual(debuffAlertPrefsOf('{"kinds":[],"minSec":-3}'), { kinds: [], minSec: 0 })
})

test('who can cure: your classes at your level, then the group; an unknown level counts as able', () => {
  const casters = cureCastersOf(
    { classes: ['WAR', 'SHM', 'ENC'], level: 5 },
    [{ name: 'Kelvan', classes: ['CLR'] }],
    [{ name: 'Kelvan', classes: ['CLR'], level: 30 }, { name: 'Ryn', classes: ['WIZ'] }, { name: 'Nobody' }]
  )
  assert.deepEqual(casters.map((c) => c.name), ['you', 'Kelvan', 'Ryn'])
  assert.equal(casters[1].level, 30, 'the roster names the set member')
  assert.deepEqual(curersOf(['disease'], casters), ['you', 'Kelvan'])
  assert.deepEqual(curersOf(['curse'], casters), ['Kelvan'], 'a level 5 shaman has no Remove Curse yet (9)')
  assert.deepEqual(curersOf(['poison'], [{ name: 'Ryn', classes: ['WIZ'] }]), [])
  assert.deepEqual(curersOf([], casters), [])
})

test('the banner names the debuff, its cure and who can cast it; no counter is no cure spell', () => {
  const casters = cureCastersOf({ classes: ['SHM'], level: 30 }, [{ name: 'Kelvan', classes: ['CLR'] }], [])
  const words = debuffCaptures(DROWSY, casters)
  assert.deepEqual(Object.keys(words).sort(), [...APP_SIGNAL_CAPTURES.debuffed].sort())
  assert.equal(applyCaptures(DEBUFFED_ALERT_BANNER, words), 'You feel drowsy: Cure Disease (you, Kelvan)')
  assert.equal(applyCaptures(DEBUFFED_ALERT_BANNER, debuffCaptures({ ...POISONED, candidates: undefined, spell: 'Weak Poison' }, [{ name: 'you', classes: ['WIZ'] }])), 'Weak Poison: Cure Poison (no one in your group)')
  assert.equal(debuffCaptures(DROWSY, [{ name: 'you', classes: [] }]).cure, 'Cure Disease (SHM BST CLR +6)', 'no classes known: the classes that can, lowest level first')
  assert.equal(applyCaptures(DEBUFFED_ALERT_BANNER, debuffCaptures(ROOTED, casters)), 'Your feet adhere to the ground: no cure spell')
  assert.equal(debuffCaptures({ ...POISONED, cureUnsure: true }, casters).cure, 'cure not known')
})

test('each landing is told once, only while fresh, only when wanted', () => {
  const snap = { landings: [POISONED, DROWSY, VULNERABLE] }
  const due = debuffsDue(snap, new Set(), NOW + 2_000, DEBUFF_ALERT_DEFAULTS)
  assert.deepEqual(due.map((l) => l.seq), [31, 40])
  assert.deepEqual(debuffsDue(snap, new Set(due.map(debuffKey)), NOW + 3_000, DEBUFF_ALERT_DEFAULTS), [])
  assert.deepEqual(debuffsDue(snap, new Set(), NOW + DEBUFF_FRESH_MS + 1, DEBUFF_ALERT_DEFAULTS), [], 'a log read from the top is old news')
  assert.deepEqual(debuffsDue(null, new Set(), NOW, DEBUFF_ALERT_DEFAULTS), [])
})

const copySeed = (seeds: readonly AlertDef[]): AlertDef[] => seeds.map((a) => ({ ...a }))
const memStore = (): Parameters<typeof seedDebuffedAlertOnce>[1] => {
  const data: Record<string, unknown> = {}
  return { get: (k: string) => data[k], set: (k: string, v: unknown) => { data[k] = v } } as unknown as Parameters<typeof seedDebuffedAlertOnce>[1]
}

test('the Debuffed alert is seeded once, off and silent, and stays deleted; Reset alerts brings it back', () => {
  const store = memStore()
  const [def] = seedDebuffedAlertOnce([], store, copySeed)
  assert.equal(def.id, DEBUFFED_ALERT_ID)
  assert.equal(def.enabled, false, 'nobody gets a banner they did not ask for')
  assert.equal(def.volume, 0, 'nothing is heard until the player raises the volume')
  assert.deepEqual(def.trigger, { type: 'app', signal: 'debuffed' })
  assert.equal(alertBannerText(def, { spell: 'Drowsy', cure: 'Cure Disease (you)' }), 'Drowsy: Cure Disease (you)')
  assert.deepEqual(seedDebuffedAlertOnce([], store, copySeed), [], 'deleted stays deleted')
  assert.equal(withDebuffedAlert([], undefined, copySeed).length, 1)
})
