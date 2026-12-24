// wikiKeyState.ts — whether the player has a usable wiki key saved (owner, 2026-12-23,
// requirements/wiki-traffic.md), for words that must be true with and without one: the Gaps tab's Copy
// tips and its hint line. The state only; the key never leaves main. Asked by `refreshWikiKeyState` when
// the tab opens (a key is saved in Preferences, another view) and after a Copy that was refused.

import { useSyncExternalStore } from 'react'
import { wikiKeyUsable, type WikiKeyState } from '@shared/wikiKey'

/** undefined until main has answered: read as a usable key, so nothing claims one is missing too early. */
let state: WikiKeyState | undefined
const listeners = new Set<() => void>()

export async function refreshWikiKeyState(): Promise<void> {
  try {
    const next = (await window.eq.wikiKeyStatus()).state
    if (next === state) return
    state = next
    for (const l of listeners) l()
  } catch {
    // Main could not answer: the words stay as they are.
  }
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useWikiKeyState(): WikiKeyState | undefined {
  return useSyncExternalStore(subscribe, () => state)
}

/** Whether a Copy click may read the wiki. */
export function useWikiKeyUsable(): boolean {
  const s = useWikiKeyState()
  return s === undefined || wikiKeyUsable(s)
}
