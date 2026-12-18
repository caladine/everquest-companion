import { test } from 'node:test'
import { withReactGlobal } from './reactGlobal.mts'
import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { applyBuffOverlayOptions, runningRowCount } from '../src/shared/buffOverlayOptions'
import { buildTimerRows, filterPermanentRows, orderTimerRows, timerDrops } from '../src/shared/buffTimers'
import type { ActiveBuff, BuffStat, BuffsSnap } from '../src/shared/buffTypes'
import { BuffTimerGroup, timeLabel } from '../src/renderer/src/overlay/buffTimerBars'

const stat = (spell: string, cls: BuffStat['cls'] = 'buff'): BuffStat => ({
  spell, cls, n: 0, medianMs: null, p25: null, p75: null, minMs: null, maxMs: null
})
const active = (spell: string, self = true): ActiveBuff => ({
  spell, self, cls: 'buff', startedTs: 1000, estimatedMs: null, p25: null, p75: null, n: 0,
  ...(!self ? { target: 'Pet' } : {})
})
const prefs = { optIn: true, showMissing: true, lines: { clarity: true, haste: true, slow: true } }
const snap = (buffs: ActiveBuff[] = []): BuffsSnap => ({
  active: buffs, stats: { clarity: stat('Clarity'), haste: stat('Haste'), slow: stat('Slow', 'debuff') }
})
const rows = (buffs: BuffsSnap) => buildTimerRows(buffs, { holds: [], ends: [] })

test('checked beneficial spells missing from self draw once; pet presence does not satisfy self', () => {
  const buffs = snap([active('Clarity II'), active('Haste', false)])
  const result = applyBuffOverlayOptions(rows(buffs), buffs, prefs)
  assert.deepEqual(result.filter((row) => row.missing).map((row) => row.name), ['Haste'])
  assert.equal(result.length, 3)
  assert.deepEqual(result.map((r) => r.group), ['self', 'self', 'target'])
  // The reminder leads the self block: gone is the soonest a buff can need a recast.
  assert.equal(result[0].missing, true)
  assert.equal(timeLabel(result[0], 0), '0s')
  assert.equal(timeLabel(result[0], 999999), '0s')
})

test('both options off hand back the rows untouched; several reminders lead the self block by name', () => {
  const buffs = snap([active('Clarity'), active('Haste', false)])
  const live = rows(buffs)
  assert.equal(applyBuffOverlayOptions(live, buffs, { optIn: true, lines: { clarity: true } }), live)
  const none = snap()
  const both = applyBuffOverlayOptions(rows(none), none, prefs)
  assert.deepEqual(both.map((r) => [r.name, r.missing === true]), [['Clarity', true], ['Haste', true]])
  const petOnly = snap([active('Haste', false)])
  const flat = orderTimerRows(applyBuffOverlayOptions(rows(petOnly), petOnly, prefs), 'none')
  assert.equal(flat[0].missing, true, 'the time-left sort puts a reminder first too')
  assert.equal(runningRowCount(flat), 1, 'the header counts the pet\'s Haste, not the two reminders')
})

test('self-only removes other targets, defaults keep them, and missing mode needs checked tracking', () => {
  const buffs = snap([active('Clarity'), active('Haste', false)])
  const live = rows(buffs)
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { optIn: false, lines: {} }), live)
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { ...prefs, optIn: false }), live)
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { ...prefs, showMissing: false, selfOnly: true }).map((r) => r.name), ['Clarity'])
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { ...prefs, selfOnly: true }).map((r) => r.name), ['Haste', 'Clarity'])
})

test('permanent rows hidden for display still satisfy presence; candidate families and ranks match', () => {
  const buffs = snap([{ ...active('Clarity'), permanent: true }, { ...active('Family'), candidates: ['Haste II', 'Other'] }])
  const shown = filterPermanentRows(rows(buffs), false)
  assert.equal(applyBuffOverlayOptions(shown, buffs, prefs).some((r) => r.missing), false)
})

test('unchecked and unknown checked names add nothing; rank variants cannot duplicate a reminder', () => {
  const buffs = snap()
  buffs.stats.rank = stat('Clarity II')
  const result = applyBuffOverlayOptions([], buffs, { ...prefs, lines: { clarity: true, haste: false, unknown: true } })
  assert.equal(result.length, 1)
  assert.equal(result[0].name, 'Clarity')
})

test('a reminder disappears on landing without announcing a buff drop and returns on fade', () => {
  const missing = applyBuffOverlayOptions([], snap(), prefs)
  const buffs = snap([active('Clarity'), active('Haste')])
  const live = applyBuffOverlayOptions(rows(buffs), buffs, prefs)
  assert.deepEqual(timerDrops(missing, live, { rebuilt: false }), [])
  assert.equal(timerDrops(live, missing, { rebuilt: false }).length, 2)
  assert.deepEqual(timerDrops(live, missing, { rebuilt: true }), [])
})

test('missing reminders render red at 0s without a dismiss action', (t) => {
  withReactGlobal(t)
  const missing = applyBuffOverlayOptions([], snap(), prefs)
  const html = renderToStaticMarkup(createElement(BuffTimerGroup, {
    label: 'Your buffs', inferred: false, rows: missing, nowMs: 2000, onDismiss: () => assert.fail('missing reminders cannot be dismissed')
  }))
  assert.match(html, /data-missing="true"/)
  assert.match(html, /color:#e07a6a/)
  assert.match(html, />0s</)
  assert.doesNotMatch(html, /buff-timer-dismiss/)
})
