// spellVendorDoneStore — the Done marks of the Gaps tab's "Spell vendors missing from the wiki" list
// (SpellVendorUpdates.tsx): `spellVendorUpdateKey` → the time it was marked, in localStorage. Its own key, not
// the rows' `eq.gaps.done`: useDoneMarks keeps that object in state and writes it whole, which would drop
// marks written beside it. An entry the wiki gains at the next data refresh leaves the list by itself.

import { localStore, useLocalStore } from '../../lib/localStore'

export const SPELL_VENDOR_DONE_KEY = 'eq.gaps.spellVendorsDone'

function read(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SPELL_VENDOR_DONE_KEY) ?? '{}')
    return parsed !== null && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

const store = localStore<ReadonlySet<string>>(SPELL_VENDOR_DONE_KEY, () => new Set(Object.keys(read())), new Set())

/** Marks or clears one entry, and tells every reader in this window. */
export function toggleSpellVendorDone(key: string): void {
  const had = read()
  const marks = key in had ? Object.fromEntries(Object.entries(had).filter(([k]) => k !== key)) : { ...had, [key]: new Date().toISOString() }
  try {
    localStorage.setItem(SPELL_VENDOR_DONE_KEY, JSON.stringify(marks))
  } catch {
    // A blocked store keeps nothing; the entry stays listed.
  }
  store.notify()
}

/** The marked entries' keys, kept current. */
export function useSpellVendorDone(): ReadonlySet<string> {
  return useLocalStore(store)
}
