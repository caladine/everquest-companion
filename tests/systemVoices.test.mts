// Windows' voice list can arrive long after it is asked for. The Alerts tab gave up after 2 s, took the empty list for
// "none" and labelled every spoken alert "not set up", for as long as the tab stayed open (GitHub run 52277083681, the
// voice-alerts spec). These tests run the real hook (hookHost.mts) and the real `speak` over a fake synthesizer.

import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mountHook, type HookHost } from './hookHost.mjs'
import { DEFAULT_VOICE_PREFS } from '../src/shared/speechText'
import { speak, type SpeechSetupGap } from '../src/renderer/src/lib/speech'
import { forgetSystemVoices, systemVoicesMissing } from '../src/renderer/src/lib/systemVoices'
import { useSpeechSetup, useVoiceOptions } from '../src/renderer/src/lib/useVoices'

const DAVID = { name: 'Microsoft David', voiceURI: 'urn:sapi:David', lang: 'en-US' }

class FakeSynth extends EventTarget {
  voices: (typeof DAVID)[] = []
  said: { onerror: ((e: { error: string }) => void) | null }[] = []
  getVoices(): (typeof DAVID)[] {
    return this.voices
  }
  speak(u: FakeSynth['said'][number]): void {
    this.said.push(u)
  }
  arrive(voices: (typeof DAVID)[]): void {
    this.voices = voices
    this.dispatchEvent(new Event('voiceschanged'))
  }
}

/** A page with a synthesizer that has no voices yet, and a clock the test moves. */
function page(t: TestContext): FakeSynth {
  const s = new FakeSynth()
  const had = ['window', 'SpeechSynthesisUtterance'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const)
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { speechSynthesis: s, eq: { isE2E: false } } })
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: class { onerror = null } })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => {
    // What one page learned is not the next one's.
    s.voices = [DAVID]
    systemVoicesMissing()
    forgetSystemVoices()
    for (const [k, d] of had) {
      if (d) Object.defineProperty(globalThis, k, d)
      else Reflect.deleteProperty(globalThis, k)
    }
  })
  return s
}

const settled = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve()
}

async function afterTheWait(t: TestContext, host: HookHost<unknown>): Promise<void> {
  await settled()
  t.mock.timers.tick(2_000)
  await settled()
  host.render()
}

test('a list still empty after the wait is not "no voices"', async (t) => {
  page(t)
  const host = mountHook<SpeechSetupGap | null>(() => useSpeechSetup('system'))
  await afterTheWait(t, host)
  assert.equal(host.value, null)
  host.unmount()
})

test('voices that arrive after the wait reach a picker that is already open', async (t) => {
  const s = page(t)
  const host = mountHook(() => useVoiceOptions('system'))
  await afterTheWait(t, host)
  assert.deepEqual(host.value, [])
  s.arrive([DAVID])
  await settled()
  assert.deepEqual(host.render().map((v) => v.label), ['Microsoft David'])
  host.unmount()
})

test('an utterance that fails with no voice there is proof, and voices that arrive take the note down', async (t) => {
  const s = page(t)
  const host = mountHook<SpeechSetupGap | null>(() => useSpeechSetup('system'))
  await afterTheWait(t, host)
  await speak('Charm break', DEFAULT_VOICE_PREFS)
  s.said[0].onerror?.({ error: 'synthesis-failed' })
  assert.equal(host.render(), 'no-voices')
  s.arrive([DAVID])
  await settled()
  assert.equal(host.render(), null)
  host.unmount()
})

test('an utterance cut short, or one that fails while there are voices, says nothing about them', async (t) => {
  const s = page(t)
  const host = mountHook<SpeechSetupGap | null>(() => useSpeechSetup('system'))
  await afterTheWait(t, host)
  await speak('one', DEFAULT_VOICE_PREFS)
  s.said[0].onerror?.({ error: 'interrupted' })
  assert.equal(host.render(), null)
  s.arrive([DAVID])
  await speak('two', DEFAULT_VOICE_PREFS)
  s.said[1].onerror?.({ error: 'synthesis-failed' })
  await settled()
  assert.equal(host.render(), null)
  host.unmount()
})
