// capturedItemsStore — the items a capture read whose name the wiki data has no page for and no
// row named (owner, 2026-10-22: a store purchase leaves no log line, so the capture itself is the
// witness). Per viewer, in localStorage beside the kept readings (itemShotsStore.ts), so the row
// and its reading survive a restart; Done hides the row as any other.

import { localStore, useLocalStore } from '../../lib/localStore'
import { capturedItemsOf, withCapturedItem, withoutCapturedItem, type CapturedItem } from '@shared/gapExtraItems'

export const CAPTURED_ITEMS_KEY = 'eq.gaps.capturedItems'
/** The newest this many are kept. */
const KEEP = 300

function load(): CapturedItem[] {
  try {
    const raw = localStorage.getItem(CAPTURED_ITEMS_KEY)
    return capturedItemsOf(raw === null ? [] : JSON.parse(raw))
  } catch {
    return []
  }
}

const store = localStore<readonly CapturedItem[]>(CAPTURED_ITEMS_KEY, load, [])

/** Keep a captured item by name (a second capture of it only moves its time). */
export function addCapturedItem(name: string, at = new Date().toISOString()): void {
  try {
    localStorage.setItem(CAPTURED_ITEMS_KEY, JSON.stringify(withCapturedItem(load(), name, at, KEEP)))
  } catch {
    // A blocked store keeps nothing; the reading stays on screen for this capture.
  }
  store.notify()
}

/**
 * Forget a captured item (owner, 2026-10-23: "i need a way to delete this captured item": a capture
 * that misread the name, `Altunable` for Earring of Experimentation, left a row of its own).
 */
export function removeCapturedItem(name: string): void {
  try {
    localStorage.setItem(CAPTURED_ITEMS_KEY, JSON.stringify(withoutCapturedItem(load(), name)))
  } catch {
    // A blocked store held nothing to remove.
  }
  store.notify()
}

export function useCapturedItems(): readonly CapturedItem[] {
  return useLocalStore(store)
}
