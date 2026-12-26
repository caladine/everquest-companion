// The alert editor's rules that a player could not see failing: a pattern or an app signal that can
// never fire, a spoken alert with no sound pack, a warning longer than the limit, a sound whose pack
// is gone, the chat panel's scroll, and a deleted alert coming back where it was.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { withReactGlobal } from './reactGlobal.mts'
import SoundPicker from '../src/renderer/src/features/alerts/SoundPicker'
import { savedSound } from '../src/renderer/src/features/alerts/audioChoice'
import { blankCondition, conditionAllAppErr, hasFireHistory, regexError } from '../src/renderer/src/features/alerts/conditionDraft'
import { listensFor, makeHalfGate } from '../src/shared/alertSignal.ts'
import { sampleCapturesFor } from '../src/shared/alertCaptures.ts'
import { respawnAlertHeard } from '../src/shared/respawnAlert.ts'
import { earlyWarnCaption } from '../src/shared/earlyWarning.ts'
import { nearEnd } from '../src/shared/chatGroups.ts'
import { upsertAlert } from '../src/shared/alertList.ts'
import type { AlertDef, AlertTrigger, SoundPack } from '../src/shared/types'

// tsx hands a .tsx default export to an .mts file as the module object.
const Picker = (SoundPicker as unknown as { default?: typeof SoundPicker }).default ?? SoundPicker

const src = (path: string): string => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('a pattern the engine cannot run is not valid: lookaround and back-references', () => {
  for (const bad of ['^(?!You ).* hits YOU', 'a(?=b)', '(?<=a )rat', '(?<!a )rat', '(\\w+) \\1', '(?<m>a) \\k<m>', '\\\\(?=x)']) {
    assert.match(regexError(bad) ?? '', /do not work here/, bad)
  }
  for (const good of ['(?<mob>\\w+) hits', '(?:a|b)', '[(?=]', 'C:\\\\1', '\\(?=', 'a\\]b']) {
    assert.equal(regexError(good), null, good)
  }
})

const app = { type: 'app', signal: 'respawnSoon' } as const
const raw = { type: 'raw', regex: 'x' } as const

test('an app signal is heard alone or in ANY, never in ALL', () => {
  const any: AlertTrigger = { type: 'any', conditions: [raw, app] }
  const all: AlertTrigger = { type: 'all', conditions: [raw, app] }
  assert.equal(listensFor(app, 'respawnSoon'), true)
  assert.equal(listensFor(any, 'respawnSoon'), true)
  assert.equal(listensFor(any, 'questComplete'), false)
  assert.equal(listensFor(all, 'respawnSoon'), false)
  assert.equal(respawnAlertHeard([{ enabled: true, trigger: any }]), 'ok')
  assert.equal(sampleCapturesFor(any)?.mob, 'Enynti')
  // a signal-only ANY keeps its history for one launch, as a plain signal does
  assert.equal(hasFireHistory({ type: 'any', conditions: [app] }, 0), false)
  assert.equal(hasFireHistory(any, 0), true)
  const draft = { ...blankCondition(), ttype: 'app' as const }
  assert.ok(conditionAllAppErr('all', draft))
  assert.equal(conditionAllAppErr('any', draft), null)
  assert.match(src('renderer/src/features/alerts/alertForm.ts'), /conditionAllAppErr\(f\.mode, c\) == null/)
  assert.match(src('renderer/src/features/alerts/player.tsx'), /listensFor\(def\.trigger, signal\)/)
})

test('a spoken alert saves with no sound pack; a sound alert still needs a sound', () => {
  assert.deepEqual(savedSound('speech', 'alan-rickman', ''), { packId: 'alan-rickman', soundId: 'input-required-input-required-01' })
  assert.equal(savedSound('sound', 'alan-rickman', ''), null)
  assert.deepEqual(savedSound('speech', 'mine', 'bell'), { packId: 'mine', soundId: 'bell' })
  assert.match(src('renderer/src/features/alerts/alertForm.ts'), /savedSound\(f\.speech\.audio, f\.packId, f\.soundId\) !== null/)
})

test('the editor says when the alert names a pack that is gone', (t) => {
  withReactGlobal(t)
  const packs = [{ id: 'alan-rickman', name: 'Alan', source: 'bundled', sounds: { a: { label: 'A' } } }] as unknown as SoundPack[]
  const draw = (packId: string, audio: 'sound' | 'speech'): string =>
    renderToStaticMarkup(createElement(Picker, { packs, packId, soundId: 'a', audio, onChange: () => undefined }))
  assert.match(draw('gone', 'sound'), /is not installed - playing Alan instead/)
  assert.doesNotMatch(draw('gone', 'speech'), /not installed/)
  assert.doesNotMatch(draw('alan-rickman', 'sound'), /not installed/)
})

test('the early warning line says what will be saved', () => {
  assert.match(earlyWarnCaption(300, false) ?? '', /^Fires 120s before .*\(120s is the most\.\)$/)
  assert.doesNotMatch(earlyWarnCaption(120, true) ?? '', /most/)
  assert.equal(earlyWarnCaption(0.4, false), null)
  assert.equal(earlyWarnCaption(0, false), null)
})

test('the chat panel follows a new message only from at or near its end', () => {
  assert.equal(nearEnd({ scrollHeight: 1000, scrollTop: 600, clientHeight: 400 }), true)
  assert.equal(nearEnd({ scrollHeight: 1000, scrollTop: 570, clientHeight: 400 }), true)
  assert.equal(nearEnd({ scrollHeight: 1000, scrollTop: 200, clientHeight: 400 }), false)
  assert.match(src('renderer/src/features/chat/ChatTellsPanel.tsx'), /if \(atEnd\.current\) end\.current\?\.scrollIntoView/)
})

test('an undone delete goes back where it was, and the row delete offers it', () => {
  const def = (id: string): AlertDef => ({ id }) as AlertDef
  const ids = (list: AlertDef[]): string[] => list.map((a) => a.id)
  assert.deepEqual(ids(upsertAlert([def('a'), def('c')], def('b'), 1)), ['a', 'b', 'c'])
  assert.deepEqual(ids(upsertAlert([def('a')], def('b'))), ['a', 'b'])
  assert.deepEqual(ids(upsertAlert([def('a'), def('b')], def('a'), 1)), ['a', 'b'])
  const view = src('renderer/src/features/alerts/AlertsView.tsx')
  assert.match(view, /onRemove: \(id\) => void removeWithUndo\(id\)/)
  assert.match(view, /store\.persistAlerts\(def, at\)/)
  assert.doesNotMatch(view, /Charm break \+ Raid target/)
})

test('an any alert with an app signal and a log condition plays once per happening', () => {
  const def: AlertDef = {
    id: 'mix',
    name: 'Mix',
    enabled: true,
    sound: { packId: 'p', soundId: 's' },
    trigger: {
      type: 'any',
      conditions: [
        { type: 'app', signal: 'bossDefeat' },
        { type: 'raw', regex: 'You have slain' }
      ]
    }
  }
  const logFirst = makeHalfGate()
  assert.equal(logFirst.log(def, 1000), true)
  assert.equal(logFirst.app(def, 1100), false)
  assert.equal(logFirst.app(def, 3000), true)

  const appFirst = makeHalfGate()
  assert.equal(appFirst.app(def, 1000), true)
  assert.equal(appFirst.log(def, 1100), false)
  assert.equal(appFirst.log(def, 3000), true)
  // log against log is the engine's cooldown (it may be per target): never held here
  assert.equal(appFirst.log(def, 3001), true)
})
