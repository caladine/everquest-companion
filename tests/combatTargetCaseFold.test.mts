// Task #59 (renderer half): ONE MOB IS ONE ROW, WHATEVER EQ CAPITALIZED IT.
//
// THE REPORT (integrator-verified against the real log): the "Damage by mob" panel showed a
// zol ghoul knight twice — the real row, plus a second row reading "0 · 0%" with a single
// resist on it. EQ writes a mob's article-led name capitalized at SENTENCE START
// ("A zol ghoul knight resisted your Smite!") and lowercase mid-sentence ("You slash a zol
// ghoul knight for 118 points of damage."), so the SAME spawn reaches the timeline ring under
// two spellings. The panel keyed by the raw `target` string, so the two spellings ranked as
// two mobs.
//
// The engine now keeps an instance's display casing stable, but that fix CANNOT retire this
// one: ring events are immutable once written, and a fight whose FIRST sighting of a mob is a
// sentence-initial line (a pull that opens on a resist, exactly as reported) stamps the
// capitalized string into the ring before any mid-sentence line exists to correct it. The
// renderer must therefore fold case-variants itself.
//
// SYNTHETIC (generated, not extracted from any log) — these are pure functions over a
// TimelineView, so a hand-built view states the case far more precisely than a log window
// could. It is deliberately ordered the way the reported fight was: the CAPITALIZED sighting
// comes FIRST, so a fold that simply kept the first-seen spelling would still show the user
// "A zol ghoul knight".

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupByTarget, skillsForTarget } from '../src/renderer/src/features/combat/dashboardData'
import type { DamageCategory, SourceKind, TimelineEvent, TimelineView } from '../src/shared/combat'

/** The reported spawn, as the damage lines spell it (mid-sentence: the mob's TRUE name). */
const MOB = 'a zol ghoul knight (230)'
/** The same spawn, as EQ spells it at the start of a sentence. */
const MOB_CAPS = 'A zol ghoul knight (230)'
/** Another mob of the same name: it shares the row, for the log cannot tell the two apart. */
const TWIN = 'a zol ghoul knight (229)'
/** A proper-named mob: its capital is its NAME, not a sentence artifact. */
const NAMED = 'The Hand of Veeshan'

function ev(
  target: string,
  amount: number,
  opts: { lane?: string; category?: DamageCategory; outcome?: 'hit' | 'miss' | 'resist'; t?: number; kind?: SourceKind } = {}
): TimelineEvent {
  return {
    t: opts.t ?? 0,
    lane: opts.lane ?? 'Melee',
    category: opts.category ?? 'melee',
    amount,
    crit: false,
    kind: opts.kind ?? 'you',
    outcome: opts.outcome ?? 'hit',
    target
  }
}

/** A resist tick in the spell's own lane (law 8 — first-class, damage-free). */
function resist(target: string, lane = 'Smite', t = 0): TimelineEvent {
  return ev(target, 0, { lane, category: 'spell', outcome: 'resist', t })
}

/**
 * The fight: the pull OPENS on a sentence-initial resist, so the capitalized spelling is the
 * first thing the ring ever holds for this mob. Folded, the knight is worth
 * 100 + 200 + 300 + 50 = 650 over 4 hits, with 1 resist and 1 miss.
 */
const EVENTS: TimelineEvent[] = [
  resist(MOB_CAPS, 'Smite', 0), // ← the first sighting, and it is capitalized
  ev(MOB_CAPS, 0, { outcome: 'miss', t: 500 }),
  ev(MOB, 100, { t: 1_000 }),
  ev(MOB, 200, { t: 2_000 }),
  ev(MOB, 300, { lane: 'Smite', category: 'spell', t: 3_000 }),
  ev(MOB_CAPS, 50, { t: 4_000 }), // a later sentence-initial line, mid-fight
  ev(TWIN, 400, { t: 5_000 }),
  ev(NAMED, 500, { t: 6_000 })
]

const TL: TimelineView = {
  id: 'e1',
  name: MOB,
  durationMs: 7_000,
  lanes: [],
  events: EVENTS,
  stanceSpans: [],
  downsampled: false,
  rawCount: EVENTS.length,
  totalCount: EVENTS.length,
  truncated: false
}

test('per-mob rows fold case-variants of ONE spawn into ONE row', () => {
  const { rows, total, estimated } = groupByTarget(TL)
  assert.equal(estimated, false, 'a hand-built exact view claims nothing')

  assert.equal(rows.length, 2, 'one row for the knights, one for the Hand')
  assert.ok(
    !rows.some((r) => r.target === MOB_CAPS),
    'the sentence-initial spelling must never surface as its own row'
  )

  const knight = rows.find((r) => r.target === 'a zol ghoul knight x2')
  assert.ok(knight, 'the row is labelled with the mid-sentence name and how many share it')
  assert.equal(knight.total, 1050, 'both spellings and the twin: 650 + 400')
  assert.equal(knight.hits, 5)
  assert.equal(knight.resists, 1, 'the opening resist counts on the mob that resisted')
  assert.equal(knight.misses, 1)

  // The lone-resist ghost the user saw is gone: no 0-damage row survives at all here.
  assert.ok(rows.every((r) => r.total > 0), 'no "0 · 0%" phantom')
  assert.equal(total, 1550, '650 + 400 + 500 — the fold moves damage between rows, never out')
})

test('mobs of one name share a row, because the log never says which of them was hit', () => {
  // Four slavedrivers with a DoT on each. The engine books every tick on the oldest one alive, so
  // the numbered labels carry 12, 3, 2 and 1 ticks where the truth was 3, 4, 5 and 6.
  const booked = [12, 3, 2, 1].flatMap((n, i) =>
    Array.from({ length: n }, () => ev(`a goblin slavedriver${i === 0 ? '' : ` (${i + 1})`}`, 30, { lane: 'Greenmist', category: 'dot' }))
  )
  const { rows, mobs } = groupByTarget({ ...TL, events: booked })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].target, 'a goblin slavedriver x4')
  assert.equal(rows[0].hits, 18, 'the one number that is known')
  assert.equal(mobs, 4)

  const detail = skillsForTarget({ ...TL, events: booked }, rows[0].key)
  assert.equal(detail.hits, 18, 'the row opens on all it stands for')
  assert.equal(detail.label, rows[0].target)
})

/** What a fight of these events calls its one row, its mob count, and what the opened row is called. */
function named(events: TimelineEvent[]): [string, number, string] {
  const tl = { ...TL, events }
  const { rows, mobs, total } = groupByTarget(tl)
  assert.equal(rows.length, 1)
  assert.equal(total, events.reduce((n, e) => n + e.amount, 0), 'the total never depends on the count')
  return [rows[0].target, mobs, skillsForTarget(tl, rows[0].key).label]
}

test('a new number is another mob only when the last one was hit under 20 s before', () => {
  // Phara Dar, 2026-12-14: nobody hit her for 22 s, she never died, and the engine numbered her again.
  const at = (gap: number): TimelineEvent[] => [ev('Phara Dar (6)', 100, { t: 113_000 }), ev('Phara Dar (7)', 50, { t: 113_000 + gap })]
  assert.deepEqual(named(at(22_000)), ['Phara Dar', 1, 'Phara Dar'])
  assert.deepEqual(named(at(20_000)), ['Phara Dar', 1, 'Phara Dar'])
  assert.deepEqual(named(at(19_000)), ['Phara Dar x2', 2, 'Phara Dar x2'])
  // One lull among four mobs: three are proven.
  const four = [0, 5, 40, 45].map((s, i) => ev(`a ghoul (${i + 41})`, 10, { t: s * 1000 }))
  assert.deepEqual(named(four), ['a ghoul x3', 3, 'a ghoul x3'])
})

test('the bare name before the number is the same mob, until a hit of ours landed on it', () => {
  // Overking Bathezid, 2026-12-18: six misses under the bare name, then the first hit numbered him.
  const swings = Array.from({ length: 6 }, () => ev('Overking Bathezid', 0, { outcome: 'miss', t: 8_000 }))
  const king = ev('Overking Bathezid (7)', 90, { t: 8_000 })
  assert.deepEqual(named([...swings, king]), ['Overking Bathezid', 1, 'Overking Bathezid'])
  // A stranger's hit is booked under the bare name too.
  assert.deepEqual(named([ev('a rock golem', 40, { kind: 'other' }), ev('a rock golem (98)', 90)]), ['a rock golem', 1, 'a rock golem'])
  // The first mob of a name has no number: your hit on it makes it a mob of its own.
  assert.deepEqual(named([ev('a rock golem', 40), ev('a rock golem (2)', 90)]), ['a rock golem x2', 2, 'a rock golem x2'])
})

test('a player is never numbered', () => {
  assert.deepEqual(named([ev('Revilus (3)', 30, { t: 116_000 }), ev('Revilus', 0, { outcome: 'miss', t: 118_000 })]), ['Revilus', 1, 'Revilus'])
  assert.deepEqual(named([ev('Revilus (3)', 30), ev('Revilus (4)', 30)]), ['Revilus', 1, 'Revilus'])
  assert.deepEqual(named([ev('Revilus (3)', 30)]), ['Revilus', 1, 'Revilus'])
})

test('one mob keeps its own number, and a proper name its capital', () => {
  const { rows, mobs } = groupByTarget({ ...TL, events: EVENTS.filter((e) => e.target !== TWIN) })
  assert.deepEqual(rows.map((r) => r.target).sort(), [NAMED, MOB].sort())
  assert.equal(mobs, 2)
})

test('the folded row still ranks honestly — pct and share are identities, not constants', () => {
  const { rows, total } = groupByTarget(TL)
  assert.equal(
    rows.reduce((s, r) => s + r.total, 0),
    total,
    'per-mob damage reconstructs the panel total'
  )
  const shares = rows.reduce((s, r) => s + r.share, 0)
  assert.ok(Math.abs(shares - 100) < 1e-9, 'shares are a partition of the outgoing total')
  const max = Math.max(...rows.map((r) => r.total))
  assert.equal(rows[0].total, max, 'sorted damage-desc')
  assert.equal(rows[0].pct, 100, 'the biggest bar fills the row')
  for (const r of rows) assert.ok(Math.abs(r.pct - (r.total / max) * 100) < 1e-9)
  for (const r of rows) assert.ok(Math.abs(r.share - (r.total / total) * 100) < 1e-9)
})

test('drilling the folded row returns the UNION of both spellings', () => {
  const detail = skillsForTarget({ ...TL, events: EVENTS.filter((e) => e.target !== TWIN) }, MOB)
  assert.equal(detail.total, 650, 'the drill total matches the row it was opened from')
  assert.equal(detail.hits, 4)
  assert.equal(detail.resists, 1)
  assert.equal(detail.misses, 1)

  const byLane = new Map(detail.rows.map((r) => [r.name, r]))
  const melee = byLane.get('Melee')
  assert.ok(melee, 'the melee lane survives the fold')
  assert.equal(melee.total, 350, '100 + 200 + 50 — the capitalized swing is in there')
  assert.equal(melee.hits, 3)
  assert.equal(melee.misses, 1)
  assert.equal(melee.max, 200)
  assert.equal(melee.min, 50, 'min over LANDED amounts — the miss tick carries no amount')

  const smite = byLane.get('Smite')
  assert.ok(smite, 'the resisted lane is a lane of its own (law 8)')
  assert.equal(smite.total, 300)
  assert.equal(smite.hits, 1)
  assert.equal(smite.resists, 1, 'the sentence-initial resist reaches the mob it belongs to')
})

test('the drill is case-insensitive from EITHER spelling', () => {
  // A persisted drill (overlays.<kind>.drill) can hold whichever spelling was on screen when
  // the user clicked; both must resolve to the same mob.
  const fromLower = skillsForTarget(TL, MOB)
  const fromUpper = skillsForTarget(TL, MOB_CAPS)
  assert.deepEqual(fromUpper.rows, fromLower.rows)
  assert.equal(fromUpper.total, fromLower.total)
  assert.equal(fromUpper.resists, fromLower.resists)

  // A drill remembered under the twin's number opens the row they share; another name stays out.
  assert.equal(skillsForTarget(TL, TWIN).total, 1050)
  assert.equal(skillsForTarget(TL, NAMED).total, 500)
})

test('an unknown-target instant still gets its own visible row', () => {
  const tl: TimelineView = {
    ...TL,
    events: [...EVENTS, { ...ev(MOB, 25, { t: 6_500 }), target: undefined }]
  }
  const { rows } = groupByTarget(tl)
  assert.equal(rows.length, 3)
  const unknown = rows.find((r) => r.target === 'unknown target')
  assert.ok(unknown, 'the unnamed-defender fallback is kept visible, not folded away')
  assert.equal(unknown.total, 25)
  assert.equal(skillsForTarget(tl, 'unknown target').total, 25)
})
