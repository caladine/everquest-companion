import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currentTrioKey, guideJourney, guideShowsOwnLog, journeyKey, manualRunStart, runReincarnation, runStartKeys, type GuideJourney } from '../src/shared/guideJourney.ts'
import type { ClassAbbr, ComboInterval, ComboSnap } from '../src/shared/classCombo.ts'
import { classDisplayName } from '../src/shared/spellLevels.ts'
import type { AASpendEvent, LevelEvent } from '../src/shared/types.ts'

const A: ClassAbbr[] = ['WAR', 'CLR', 'WIZ']
const B: ClassAbbr[] = ['ENC', 'MNK', 'DRU']
function interval(start: number, classes = A, patch: Partial<ComboInterval> = {}): ComboInterval {
  return {
    id: `at-${String(start)}`, startTs: start, startLo: start, startHi: start,
    endTs: null, endLo: null, endHi: null, startReason: 'who', expectedSlots: 3,
    slots: classes.map((abbr) => ({ candidates: [abbr], confidence: 1, provenance: 'who', because: [] })),
    levelLo: null, levelHi: null, evidenceCount: 1, userLocked: false, ...patch
  }
}
function snap(...intervals: ComboInterval[]): ComboSnap {
  return { intervals, current: intervals.at(-1) ?? null, ready: true }
}
const ding = (ts: number, level: number): { ts: number; level: number } => ({ ts, level })
const input = { reincarnation: null, manualStart: null, now: 1000 }

test('current trio uses its first recorded ding, never an old trio or invented level one', () => {
  const combo = snap(interval(100, A, { endTs: 500 }), interval(500, B))
  const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(550, 10), ding(700, 11)] })
  assert.equal(result?.trioKey, 'DRU/ENC/MNK')
  assert.equal(result?.startTs, 550)
  assert.equal(result?.startLevel, 10)
  assert.equal(result?.availableFrom, 500)
  assert.equal(result?.source, 'detected')
})

test('adjacent equal trios join despite slot order, and canonicalization never mutates slots', () => {
  const combo = snap(interval(100, A, { endTs: 500 }), interval(500, [...A].reverse()))
  const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(600, 3)] })
  assert.equal(result?.trioKey, 'CLR/WAR/WIZ')
  assert.equal(result?.startTs, 200)
  assert.equal(combo.intervals[0].slots[0].candidates[0], 'WAR')
})

test('unknown and untrustworthy current loadouts cannot name a trio', () => {
  const unknown = interval(100)
  unknown.slots[2].candidates.push('ENC')
  const uncertain = interval(100, A, { levelRegressed: true })
  uncertain.slots.forEach((slot) => { slot.provenance = 'inferred' })
  for (const combo of [snap(unknown), snap(uncertain), snap(interval(100, A.slice(0, 2))),
    { ...snap(interval(100)), ready: false }, snap()]) {
    assert.equal(guideJourney({ ...input, combo, levels: [ding(200, 2)] }), null)
  }
})

test('fuzzy start takes its safe upper edge and ignores future dings', () => {
  const combo = snap(interval(100, A, { startLo: 50, startHi: 200 }))
  const result = guideJourney({ ...input, combo, levels: [ding(150, 2), ding(200, 3), ding(1100, 4)] })
  assert.equal(result?.startTs, 200)
  assert.equal(result?.startLevel, 3)
  assert.equal(result?.availableFrom, 200)
})

test('a level-drop boundary prevents joining the same classes across resets', () => {
  for (const reset of [{ startReason: 'levelDrop' as const }, { startAlso: ['levelDrop' as const] }]) {
    const combo = snap(interval(100, A, { endTs: 500 }), interval(500, A, reset))
    const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(550, 2)] })
    assert.equal(result?.startTs, 550)
    assert.equal(result?.availableFrom, 500)
  }
})

test('only the latest regression inside a stated interval belongs to the current run', () => {
  const result = guideJourney({ ...input, combo: snap(interval(100)),
    levels: [ding(200, 20), ding(300, 2), ding(400, 10), ding(600, 2), ding(800, 3)], manualStart: 350 })
  assert.equal(result?.startTs, 600)
  assert.equal(result?.startLevel, 2)
  assert.equal(result?.availableFrom, 600)
  assert.equal(result?.source, 'detected')
})

test('gaps, unknown intervals and another loadout break a previous matching run', () => {
  const unknown = interval(300, A, { endTs: 500 })
  unknown.slots[0].candidates.push('ENC')
  for (const combo of [
    snap(interval(100, A, { endTs: 400 }), interval(500)),
    snap(interval(100, A, { endTs: 300 }), unknown, interval(500)),
    snap(interval(100, A, { endTs: 300 }), interval(300, B, { endTs: 500 }), interval(500))
  ]) {
    const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(600, 3)], manualStart: 200 })
    assert.equal(result?.availableFrom, 500)
    assert.equal(result?.startTs, 600)
    assert.equal(result?.source, 'detected')
  }
})

test('a manual restart uses the last known level and can start exactly now', () => {
  const result = guideJourney({ ...input, combo: snap(interval(100)),
    levels: [ding(200, 10), ding(800, 11)], manualStart: input.now })
  assert.equal(result?.source, 'manual')
  assert.equal(result?.startTs, input.now)
  assert.equal(result?.startLevel, 11)
})

test('manual start before first ding is accepted but does not invent a starting level', () => {
  const result = guideJourney({ ...input, combo: snap(interval(100)), levels: [ding(200, 10)], manualStart: 150 })
  assert.equal(result?.source, 'manual')
  assert.equal(result?.startLevel, null)
  assert.equal(result?.startTs, 150)
})

test('invalid manual starts fall back to detection', () => {
  for (const manualStart of [99, 1001, NaN, Infinity]) {
    const result = guideJourney({ ...input, combo: snap(interval(100)), levels: [ding(200, 10)], manualStart })
    assert.equal(result?.source, 'detected')
    assert.equal(result?.startTs, 200)
  }
})

test('no ding exposes identity and a Start run state; a cap ding remains valid', () => {
  const combo = snap(interval(100))
  const empty = guideJourney({ ...input, combo, levels: [] })
  assert.equal(empty?.startTs, null)
  assert.equal(empty?.source, null)
  assert.ok(empty?.reason)
  assert.equal(guideJourney({ ...input, combo, levels: [ding(200, 50)] })?.startLevel, 50)
  const manual = guideJourney({ ...input, combo, levels: [], manualStart: 1000 })
  assert.equal(manual?.source, 'manual')
  assert.equal(manual?.startTs, 1000)
  assert.equal(manual?.startLevel, null)
})

// THE RUN IS MY LOG'S ONLY (owner, 2026-12-06: "remove current trio from developers that makes no sense").
test("the developer's route never shows My log or the run, even with the run's checkbox ticked", () => {
  assert.equal(guideShowsOwnLog('dev', true, true), false)
  assert.equal(guideShowsOwnLog('dev', false, false), false)
})

test('My log shows when picked, whether or not it has rows or a run', () => {
  assert.equal(guideShowsOwnLog('log', false, false), true)
  assert.equal(guideShowsOwnLog('log', true, true), true)
})

test("auto shows My log when it has rows, or a run is on (a run's empty scope keeps its checkbox)", () => {
  assert.equal(guideShowsOwnLog('auto', true, false), true)
  assert.equal(guideShowsOwnLog('auto', false, true), true)
  assert.equal(guideShowsOwnLog('auto', false, false), false)
})

// THE LAST INDICATION (owner, 2026-12-06: "use the standard way we do it, ask them to do /who or use
// the last indication of their classes/race?").
const ALL: ClassAbbr[] = ['WAR', 'CLR', 'WIZ', 'ENC', 'MNK', 'DRU', 'SHM', 'PAL', 'SHD', 'RNG', 'ROG', 'BRD', 'NEC', 'MAG', 'BST', 'BER']
function partial(start: number, known: ClassAbbr[], patch: Partial<ComboInterval> = {}): ComboInterval {
  const open = interval(start, A, { startReason: 'evidenceShift', ...patch })
  open.slots = [
    ...known.map((abbr) => ({ candidates: [abbr], confidence: 1, provenance: 'who' as const, because: [] })),
    ...Array.from({ length: 3 - known.length }, () => ({ candidates: [...ALL], confidence: 0, provenance: 'inferred' as const, because: [] }))
  ]
  return open
}

test('a current stretch that names only part of the trio carries the last trio the log resolved, saying when', () => {
  const combo = snap(interval(100, A, { endTs: 500 }), partial(500, ['WAR']))
  assert.equal(currentTrioKey(combo), 'CLR/WAR/WIZ')
  const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(600, 3)] })
  assert.equal(result?.trioKey, 'CLR/WAR/WIZ')
  assert.equal(result?.lastSeen, 500)
  assert.equal(result?.startTs, 200, 'the run counts back from the stretch that named all three')
})

test('a class outside the last trio, or a level drop, since then names no trio: the Guide asks for a /who', () => {
  const changed = snap(interval(100, A, { endTs: 500 }), partial(500, ['ENC']))
  assert.equal(currentTrioKey(changed), null)
  assert.equal(guideJourney({ ...input, combo: changed, levels: [] }), null)
  const reset = snap(interval(100, A, { endTs: 500 }), partial(500, ['WAR'], { startReason: 'levelDrop' }))
  assert.equal(currentTrioKey(reset), null)
})

test('a resolved current stretch never says "last seen"', () => {
  const result = guideJourney({ ...input, combo: snap(interval(100, A)), levels: [ding(200, 2)] })
  assert.equal(result?.lastSeen, undefined)
})

// BELOW LEVEL 10 THE RUN IS ON TWO CLASSES (owner, 2026-12-07): the tertiary unlocks at 10, so a
// resolved 2-class character gets a run, and the trio's run continues it once the third class arrives.
const PAIR: ClassAbbr[] = ['MNK', 'ENC']
const pair = (start: number, patch: Partial<ComboInterval> = {}): ComboInterval => interval(start, PAIR, { expectedSlots: 2, ...patch })

test('a 2-class character below 10 gets a run on its two classes, detected from its level-ups', () => {
  const combo = snap(pair(100))
  assert.equal(currentTrioKey(combo), 'ENC/MNK')
  assert.deepEqual(runStartKeys(combo, null), ['ENC/MNK'])
  const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(300, 3)] })
  assert.equal(result?.trioKey, 'ENC/MNK')
  assert.deepEqual(result?.classes, ['ENC', 'MNK'])
  assert.equal(result?.startTs, 200)
  assert.equal(result?.startLevel, 2)
  assert.equal(result?.source, 'detected')
  assert.equal(result?.lastSeen, undefined)
})

test('a 2-class stretch in doubt, or with one class twice, names no run', () => {
  const uncertain = pair(100, { levelRegressed: true })
  uncertain.slots.forEach((slot) => { slot.provenance = 'inferred' })
  for (const combo of [snap(uncertain), snap(interval(100, ['ENC', 'ENC'], { expectedSlots: 2 }))]) {
    assert.equal(currentTrioKey(combo), null)
    assert.equal(guideJourney({ ...input, combo, levels: [ding(200, 2)] }), null)
  }
})

test('the third class at 10 continues the 2-class run: the start stays at the pair stretch', () => {
  const combo = snap(pair(100, { endTs: 500 }), interval(500, B))
  assert.deepEqual(runStartKeys(combo, null), ['DRU/ENC/MNK', 'ENC/MNK'])
  const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(550, 10), ding(700, 11)] })
  assert.equal(result?.trioKey, 'DRU/ENC/MNK')
  assert.equal(result?.availableFrom, 100)
  assert.equal(result?.startTs, 200)
  assert.equal(result?.startLevel, 2)
})

test('a hand start made under the 2-class key still applies once the trio arrives', () => {
  const combo = snap(pair(100, { endTs: 500 }), interval(500, B))
  const keys = runStartKeys(combo, null).map((classes) => journeyKey('Bob', 'oggok', classes))
  assert.deepEqual(keys, ['bob_oggok:dru/enc/mnk', 'bob_oggok:enc/mnk'])
  assert.equal(manualRunStart({ 'bob_oggok:enc/mnk': 150 }, keys), 150)
  assert.equal(manualRunStart({ 'bob_oggok:enc/mnk': 150, 'bob_oggok:dru/enc/mnk': 600 }, keys), 600, "the trio's own start wins")
  assert.equal(manualRunStart({ 'bob_oggok:enc/war': 150 }, keys), null)
  const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(550, 10)], manualStart: 150 })
  assert.equal(result?.source, 'manual')
  assert.equal(result?.startTs, 150)
})

test('a reset, a gap, or a pair outside the trio breaks the 2-class run at the unlock', () => {
  for (const combo of [
    snap(pair(100, { endTs: 500 }), interval(500, B, { startReason: 'levelDrop' })),
    snap(pair(100, { endTs: 400 }), interval(500, B)),
    snap(interval(100, ['ENC', 'WAR'], { expectedSlots: 2, endTs: 500 }), interval(500, B))
  ]) {
    assert.deepEqual(runStartKeys(combo, null), ['DRU/ENC/MNK'])
    const result = guideJourney({ ...input, combo, levels: [ding(200, 2), ding(550, 2)], manualStart: 150 })
    assert.equal(result?.availableFrom, 500)
    assert.equal(result?.startTs, 550)
    assert.equal(result?.source, 'detected')
  }
})

test('a trio before the 2-class stretch is not joined across it', () => {
  const combo = snap(interval(50, B, { endTs: 100 }), pair(100, { endTs: 500 }), interval(500, B))
  assert.equal(guideJourney({ ...input, combo, levels: [ding(60, 20), ding(200, 2)] })?.availableFrom, 100)
})

test('after a 2-class stretch, a 3-slot stretch still naming part of it asks for a /who, not the pair', () => {
  const combo = snap(pair(100, { endTs: 500 }), partial(500, ['ENC', 'MNK']))
  assert.equal(currentTrioKey(combo), null)
  assert.equal(guideJourney({ ...input, combo, levels: [ding(200, 2)] }), null)
})

// A RUN FOUND BY ITSELF STARTS AT ITS REINCARNATION (owner, 2026-12-27), so level 1 counts. Seconds,
// not the small numbers above: lines within two seconds are one reincarnation.
const S = 1000
const NOW = 1000 * S
/** One reincarnation as the log prints it: a race line and three class lines in one second. */
function reinc(sec: number, classes: ClassAbbr[] = A, rank?: number): AASpendEvent[] {
  const stated = rank === undefined ? {} : { rank }
  const tail = rank === undefined ? '' : ` ${String(rank)}`
  return [`Race Reincarnation: Iksar${tail}`, ...classes.map((c) => `Class Reincarnation: ${classDisplayName(c)}${tail}`)]
    .map((ability) => ({ ts: sec * S, ability, cost: 0, ...stated }))
}
const up = (sec: number, level: number): LevelEvent => ding(sec * S, level)
const since = (sec: number, classes = A, patch: Partial<ComboInterval> = {}): ComboInterval => interval(sec * S, classes, patch)
const until = (sec: number): Partial<ComboInterval> => ({ endTs: sec * S })
const DROP = { startReason: 'levelDrop' as const }
/** The steps `useGuideRun` takes. */
function found(o: { combo: ComboSnap; levels: LevelEvent[]; spends: AASpendEvent[]; starts?: Record<string, number> }): GuideJourney | null {
  const { combo, levels, spends, starts = {} } = o
  const reincarnation = runReincarnation({ combo, levels, spends, now: NOW })
  return guideJourney({ combo, levels, reincarnation, manualStart: manualRunStart(starts, runStartKeys(combo, reincarnation)), now: NOW })
}
const read = (run: GuideJourney | null): unknown[] => [run?.trioKey, run?.startTs, run?.startLevel, run?.source]
const KEY = 'CLR/WAR/WIZ'

test('a detected run starts at its reincarnation, at level 1, not at the first ding after it', () => {
  // class detection cuts at the first ding, so the reincarnation is inside the stretch before
  const combo = snap(since(100, A, until(320)), since(320, A, DROP))
  const levels = [up(200, 50), up(320, 2), up(400, 3)]
  const run = found({ combo, levels, spends: reinc(300) })
  assert.deepEqual(read(run), [KEY, 300 * S, 1, 'detected'])
  assert.equal(run?.availableFrom, 300 * S)
  assert.deepEqual(read(found({ combo, levels, spends: [] })), [KEY, 320 * S, 2, 'detected'], 'no line in the log: the first ding')
})

test('the new run shows straight after the reincarnation: its lines name the classes', () => {
  const levels = [up(200, 50)]
  assert.deepEqual(read(found({ combo: snap(since(100)), levels, spends: reinc(300) })), [KEY, 300 * S, 1, 'detected'])
  assert.deepEqual(read(found({ combo: snap(since(100, B)), levels, spends: reinc(300) })), [KEY, 300 * S, 1, 'detected'],
    'the open stretch is still the loadout from before it')
})

test('it stays one run while class detection catches up: unknown, then two classes, then three', () => {
  const levels = [up(200, 50), up(320, 2), up(500, 10)]
  const spends = reinc(300, B)
  const old = since(100, A, until(320))
  for (const combo of [
    snap(old, partial(320 * S, [], DROP)),
    snap(old, since(320, PAIR, { ...DROP, expectedSlots: 2 })),
    snap(old, since(320, PAIR, { ...DROP, ...until(500), expectedSlots: 2 }), since(500, B))
  ]) assert.deepEqual(read(found({ combo, levels, spends })), ['DRU/ENC/MNK', 300 * S, 1, 'detected'])
})

test('a reincarnation of other classes never starts this run', () => {
  const combo = snap(since(100, B, until(320)), since(320, A, DROP))
  const levels = [up(200, 50), up(320, 2)]
  assert.deepEqual(read(found({ combo, levels, spends: reinc(300, B) })), [KEY, 320 * S, 2, 'detected'])
  assert.deepEqual(read(found({ combo, levels, spends: reinc(300, ['WAR', 'CLR', 'ENC']) })), [KEY, 320 * S, 2, 'detected'], 'two of three is not it')
})

test('a re-logged reincarnation line does not move the start', () => {
  const combo = snap(since(100, A, until(320)), since(320, A, DROP))
  const levels = [up(200, 50), up(320, 2), up(400, 20)]
  const start = [KEY, 300 * S, 1, 'detected']
  assert.deepEqual(read(found({ combo, levels, spends: [...reinc(300), ...reinc(450)] })), start, 'the same rank again')
  assert.deepEqual(read(found({ combo, levels: [...levels, up(600, 21)], spends: [...reinc(300), ...reinc(450, A, 2)] })), start,
    'a new rank whose next ding is no reset')
})

test('a class swap inside the run: back on the classes, it starts where they came back', () => {
  const spends = reinc(300)
  const first = since(320, A, { ...DROP, ...until(500) })
  const away = snap(since(100, A, until(320)), first, since(500, B))
  assert.equal(found({ combo: away, levels: [up(200, 50), up(320, 2), up(400, 20)], spends })?.trioKey, 'DRU/ENC/MNK')
  const back = snap(since(100, A, until(320)), first, since(500, B, until(600)), since(600, A))
  // with a ding on the other loadout, and with none
  for (const other of [[up(550, 31)], []]) {
    const run = found({ combo: back, levels: [up(200, 50), up(320, 2), up(400, 20), ...other, up(700, 21)], spends })
    assert.deepEqual(read(run), [KEY, 700 * S, 21, 'detected'])
  }
})

test('dings that fall since the reincarnation are another run whose line is missing', () => {
  const combo = snap(since(100, A, until(320)), since(320, A, { ...DROP, ...until(700) }), since(700, A, DROP))
  const levels = [up(200, 50), up(320, 2), up(600, 50), up(700, 2), up(800, 3)]
  assert.deepEqual(read(found({ combo, levels, spends: reinc(300) })), [KEY, 700 * S, 2, 'detected'], 'not the older run')
  assert.deepEqual(read(found({ combo, levels, spends: [...reinc(300), ...reinc(650, A, 2)] })), [KEY, 650 * S, 1, 'detected'], 'the newest of two')
})

test('a finished run keeps its reincarnation until the next one', () => {
  const combo = snap(since(100, B, until(320)), since(320, A, DROP))
  assert.deepEqual(read(found({ combo, levels: [up(320, 2), up(600, 55)], spends: reinc(300) })), [KEY, 300 * S, 1, 'detected'])
})

test('a hand start inside the run wins; one from before the reincarnation does not', () => {
  const combo = snap(since(100, A, until(320)), since(320, A, DROP))
  const o = { combo, levels: [up(200, 50), up(320, 2), up(400, 3)], spends: reinc(300) }
  assert.deepEqual(read(found({ ...o, starts: { [KEY]: 450 * S } })), [KEY, 450 * S, 3, 'manual'])
  assert.deepEqual(read(found({ ...o, starts: { [KEY]: 310 * S } })), [KEY, 310 * S, 1, 'manual'], 'level 1 before the first ding')
  assert.deepEqual(read(found({ ...o, starts: { [KEY]: 250 * S } })), [KEY, 300 * S, 1, 'detected'])
})

test('a press under the two-class key holds, whatever an older run of the trio left behind', () => {
  const combo = snap(since(100, A, until(320)), since(320, PAIR, { ...DROP, ...until(500), expectedSlots: 2 }), since(500, B))
  const o = { combo, levels: [up(200, 50), up(320, 2), up(500, 10)], spends: reinc(300, B) }
  assert.deepEqual(runStartKeys(combo, { ts: 300 * S, classes: ['DRU', 'ENC', 'MNK'] }), ['DRU/ENC/MNK', 'ENC/MNK'])
  assert.deepEqual(read(found({ ...o, starts: { 'DRU/ENC/MNK': 50 * S, 'ENC/MNK': 350 * S } })), ['DRU/ENC/MNK', 350 * S, 2, 'manual'])
})

test('both spellings of Shadow Knight, and a line that names no class we know', () => {
  const combo = snap(since(100))
  const named = (name: string): AASpendEvent[] => reinc(300).map((s) => ({ ...s, ability: s.ability.replace('Wizard', name) }))
  for (const name of ['Shadow Knight', 'Shadowknight']) assert.equal(found({ combo, levels: [], spends: named(name) })?.trioKey, 'CLR/SHD/WAR')
  assert.equal(runReincarnation({ combo, levels: [], spends: named('Tinker'), now: NOW }), null)
  assert.equal(runReincarnation({ combo: { ...combo, ready: false }, levels: [], spends: reinc(300), now: NOW }), null)
  assert.equal(runReincarnation({ combo, levels: [], spends: reinc(2000), now: NOW }), null, 'later than now')
})
