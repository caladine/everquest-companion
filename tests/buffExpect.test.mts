// Queue item 8, plan U5 (owner 2026-12-22: "Queue it all and do it all"): buffs I expect, per character, red when
// missing. An extension of "Show checked buffs when missing": a character that pins some checked lines is reminded of
// those only; one that pins none keeps today's reminder for every checked buff (shared/buffExpect.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyBuffAllowPatch, normalizeBuffAllowPrefs, sameBuffAllowPrefs, type BuffAllowPrefs } from '../src/shared/buffAllow'
import { expectedLines, MAX_EXPECT_LINES } from '../src/shared/buffExpect'
import { applyBuffOverlayOptions } from '../src/shared/buffOverlayOptions'
import { buildTimerRows } from '../src/shared/buffTimers'
import type { ActiveBuff, BuffStat, BuffsSnap } from '../src/shared/buffTypes'

const stat = (spell: string): BuffStat => ({ spell, cls: 'buff', n: 0, medianMs: null, p25: null, p75: null, minMs: null, maxMs: null })
const on = (spell: string): ActiveBuff => ({ spell, self: true, cls: 'buff', startedTs: 1000, estimatedMs: null, p25: null, p75: null, n: 0 })
// one checked list shared by the owner's shaman and warrior: Spirit of Wolf, Inner Fire and Clarity
const BASE: BuffAllowPrefs = { optIn: true, showMissing: true, lines: { 'spirit of wolf': true, 'inner fire': true, clarity: true } }
const SNAP: BuffsSnap = { active: [on('Inner Fire')], stats: { a: stat('Spirit of Wolf'), b: stat('Inner Fire'), c: stat('Clarity') } }
const missing = (prefs: BuffAllowPrefs, character: string | null): string[] =>
  applyBuffOverlayOptions(buildTimerRows(SNAP, { holds: [], ends: [] }), SNAP, prefs, { character })
    .filter((r) => r.missing === true)
    .map((r) => r.name)

test('no pins: every checked buff not on you is missing, for every character (today\'s rule)', () => {
  assert.deepEqual(missing(BASE, 'drywrought_oggok'), ['Clarity', 'Spirit of Wolf'])
  assert.deepEqual(missing(BASE, null), ['Clarity', 'Spirit of Wolf'])
})

test('a character with pins is reminded of its pinned lines only; another character keeps the whole checked list', () => {
  const pinned = applyBuffAllowPatch(BASE, { expect: { character: 'Drywrought_Oggok', line: 'spirit of wolf', on: true } })
  assert.deepEqual(pinned.expect, { drywrought_oggok: ['spirit of wolf'] })
  assert.deepEqual(missing(pinned, 'drywrought_oggok'), ['Spirit of Wolf'])
  assert.deepEqual(missing(pinned, 'kaltinril_oggok'), ['Clarity', 'Spirit of Wolf'])
  // a pinned line that is no longer checked reminds of nothing: the checked list stays the one list
  const unchecked = applyBuffAllowPatch(pinned, { lines: { 'spirit of wolf': false } })
  assert.deepEqual(missing(unchecked, 'drywrought_oggok'), [])
  // unpinning the last one goes back to every checked buff, and the stored map drops the character
  const unpinned = applyBuffAllowPatch(pinned, { expect: { character: 'drywrought_oggok', line: 'spirit of wolf', on: false } })
  assert.equal(unpinned.expect, undefined)
  assert.deepEqual(missing(unpinned, 'drywrought_oggok'), ['Clarity', 'Spirit of Wolf'])
})

test('the stored pins are cleaned by the allow-list\'s own normalizer, bounded, and compared for no-op writes', () => {
  const raw = { optIn: true, lines: {}, expect: { ' Drywrought_Oggok ': ["Spirit of Wolf", 'spirit of wolf', 7, ''], '': ['clarity'], kaltinril_oggok: 'clarity' } }
  const clean = normalizeBuffAllowPrefs(raw)
  assert.deepEqual(clean.expect, { drywrought_oggok: ['spirit of wolf'] })
  assert.deepEqual([...(expectedLines(clean.expect, 'DRYWROUGHT_OGGOK') ?? [])], ['spirit of wolf'])
  assert.equal(expectedLines(clean.expect, 'kaltinril_oggok'), null)
  const many = normalizeBuffAllowPrefs({ optIn: true, lines: {}, expect: { x_y: Array.from({ length: 500 }, (_v, i) => `buff ${String(i)}`) } })
  assert.equal(many.expect?.x_y?.length, MAX_EXPECT_LINES)
  assert.equal(sameBuffAllowPrefs(clean, normalizeBuffAllowPrefs(raw)), true)
  assert.equal(sameBuffAllowPrefs(clean, { ...clean, expect: undefined }), false)
  // a malformed patch changes nothing
  assert.equal(sameBuffAllowPrefs(applyBuffAllowPatch(clean, { expect: { character: 3, line: 'x', on: true } }), clean), true)
})
