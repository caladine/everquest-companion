// windowUpdatesStore - the known items whose captured window the wiki page states otherwise (owner,
// 2026-12-06, AH1; shared/itemWindowDiff.ts). Per viewer, in localStorage beside the captured items
// (capturedItemsStore.ts), so the row survives a restart; Done hides it as any other row.

import { localStore, useLocalStore } from '../../lib/localStore'
import { hasWindowUpdate, keptWindowUpdatesOf, withoutWindowUpdate, withWindowUpdate, type KeptWindowUpdate, type WindowUpdate } from '@shared/itemWindowDiff'

export const WINDOW_UPDATES_KEY = 'eq.gaps.windowUpdates'
/** The newest this many are kept. */
const KEEP = 200

function load(): KeptWindowUpdate[] {
  try {
    const raw = localStorage.getItem(WINDOW_UPDATES_KEY)
    return keptWindowUpdatesOf(raw === null ? [] : JSON.parse(raw))
  } catch {
    return []
  }
}

const store = localStore<readonly KeptWindowUpdate[]>(WINDOW_UPDATES_KEY, load, [])

function save(items: KeptWindowUpdate[]): void {
  try {
    localStorage.setItem(WINDOW_UPDATES_KEY, JSON.stringify(items))
  } catch {
    // A blocked store keeps nothing; the capture's status still shows on the bar.
  }
  store.notify()
}

/** Keep this item's update (a second capture of it replaces the first). */
export function addWindowUpdate(name: string, update: WindowUpdate, at = new Date().toISOString()): void {
  save(withWindowUpdate(load(), { name, at, update }, KEEP))
}

/** Forget this item's update: a newer capture agrees with the page, or the player removed the capture. */
export function removeWindowUpdate(name: string): void {
  const items = load()
  const next = withoutWindowUpdate(items, name)
  if (next.length !== items.length) save(next)
}

/** Is this item an "Update page" row now (outside a render: the capture path asks). */
export function hasWindowUpdateNow(name: string): boolean {
  return hasWindowUpdate(load(), name)
}

export function useWindowUpdates(): readonly KeptWindowUpdate[] {
  return useLocalStore(store)
}
