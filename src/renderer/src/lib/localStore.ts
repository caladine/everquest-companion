// lib/localStore.ts — ONE localStorage-BACKED LIST OR SET, live in every reader of this window: the shape the Gaps
// tab's kept lists had each written out (heldSeenStore, capturedItemsStore, windowUpdatesStore, spellVendorDoneStore).
// The snapshot reads the key again on every call and parses only when the stored string moved, so it stays the same
// reference between changes; another window's write arrives through the `storage` event, this window's through
// `notify`. A blocked store reads as the last value it gave.

import { useSyncExternalStore } from 'react'

export interface LocalStore<T> {
  /** The value as stored now, the same reference while the stored string is unchanged. */
  snapshot: () => T
  subscribe: (onChange: () => void) => () => void
  /** Tell every reader in this window that the stored value was written. */
  notify: () => void
}

/** The store under `key`: `load` reads and parses it (its own fallback on a bad value), `empty` until the first read. */
export function localStore<T>(key: string, load: () => T, empty: T): LocalStore<T> {
  const listeners = new Set<() => void>()
  let cached: { raw: string | null; value: T } = { raw: null, value: empty }
  const snapshot = (): T => {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(key)
    } catch {
      return cached.value
    }
    if (raw !== cached.raw) cached = { raw, value: load() }
    return cached.value
  }
  const subscribe = (onChange: () => void): (() => void) => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === null || e.key === key) onChange()
    }
    listeners.add(onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(onChange)
      window.removeEventListener('storage', onStorage)
    }
  }
  const notify = (): void => {
    for (const l of listeners) l()
  }
  return { snapshot, subscribe, notify }
}

/** The store's value, live. */
export function useLocalStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot)
}
