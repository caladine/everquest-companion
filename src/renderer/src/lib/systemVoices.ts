// systemVoices.ts: which voices Windows has, and whether speaking with them has failed.
//
// `speechSynthesis.getVoices()` IS ASYNC IN DISGUISE. On a cold renderer it returns an EMPTY array and fires
// `voiceschanged` once the platform's voice list has loaded, which on a slow or busy PC can take longer than any
// wait. So an empty list means "not yet", never "none": nothing may tell a player that voices are missing from it.
// A list that arrives late reaches every subscriber (`onSystemVoices`).
//
// The one proof that there is nothing to speak with is an utterance that FAILED while the list was empty.

/** How long one ask waits for a list that is not there yet. The subscription goes on after it. */
const VOICES_TIMEOUT_MS = 2000

let voicesPromise: Promise<SpeechSynthesisVoice[]> | null = null
let failedWithNone = false
const listeners = new Set<() => void>()

export function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
}

/**
 * The voices, waited for a short while when the list is still empty. Kept, because the list is stable for the app's
 * lifetime, except when it came back empty: that is the one answer worth asking again.
 */
export function loadSystemVoices(): Promise<SpeechSynthesisVoice[]> {
  if (voicesPromise) return voicesPromise
  const s = synth()
  if (!s) return Promise.resolve([])
  const ready = s.getVoices()
  if (ready.length) {
    voicesPromise = Promise.resolve(ready)
    return voicesPromise
  }
  const asked = new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const finish = (): void => {
      if (timer !== null) clearTimeout(timer)
      timer = null
      s.removeEventListener('voiceschanged', finish)
      resolve(s.getVoices())
    }
    timer = setTimeout(finish, VOICES_TIMEOUT_MS)
    s.addEventListener('voiceschanged', finish)
  }).then((list) => {
    if (!list.length && voicesPromise === asked) voicesPromise = null
    return list
  })
  voicesPromise = asked
  return asked
}

/** Forget the kept list (the preferences panel's refresh). */
export function forgetSystemVoices(): void {
  voicesPromise = null
}

function tell(): void {
  for (const listener of [...listeners]) listener()
}

/** The platform's list moved: what was kept is old. */
function voicesMoved(): void {
  forgetSystemVoices()
  tell()
}

/** Hear every later change of the list, and of `systemVoicesMissing`. Returns the unsubscribe. */
export function onSystemVoices(listener: () => void): () => void {
  if (listeners.size === 0) synth()?.addEventListener('voiceschanged', voicesMoved)
  listeners.add(listener)
  return () => {
    if (listeners.delete(listener) && listeners.size === 0) synth()?.removeEventListener('voiceschanged', voicesMoved)
  }
}

/** An utterance failed. Only one that failed while there was no voice says anything about the voices. */
export function noteSystemSpeechFailed(): void {
  if (failedWithNone || (synth()?.getVoices().length ?? 0) > 0) return
  failedWithNone = true
  tell()
}

/** Is there proof that this PC has nothing to speak with? It ends the moment a voice is there. */
export function systemVoicesMissing(): boolean {
  const s = synth()
  if (!s) return true
  if (failedWithNone && s.getVoices().length > 0) failedWithNone = false
  return failedWithNone
}
