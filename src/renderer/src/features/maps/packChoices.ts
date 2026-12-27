// maps/packChoices.ts — which kinds of mark the player wants in the in-game map pack (owner, 2026-12-27: "They should be able
// to exclude or include as they want"). One stored switch a kind (onOffStore.ts), its default the shared table's
// (mapMarkers.ts PACK_STYLES), so nothing stored, or something unreadable, is the default. The Zone map's own switches
// (Hide unnamed, Named only) are its own: these never move them.

import { useMemo, useSyncExternalStore } from 'react'
import { DEFAULT_KINDS, MARKER_KINDS, PACK_STYLES, type MarkerKind, type PackMade } from '../../../../shared/mapMarkers'
import { onOffStore, type OnOffStore } from './onOffStore'

export const packChoiceKey = (kind: MarkerKind): string => `eq.maps.pack.${kind}`

const listeners = new Set<() => void>()
const STORES = Object.fromEntries(MARKER_KINDS.map((k) => [k, onOffStore(packChoiceKey(k), PACK_STYLES[k].off !== true, listeners)])) as Record<MarkerKind, OnOffStore>

/** Everything the player picks for the pack. */
export type PackChoices = Readonly<Pick<PackMade, 'symbols'> & { kinds: readonly MarkerKind[] }>

/** Draw the symbols of the kinds that have one (PACK_STYLES `shape`). */
export const PACK_SYMBOLS_KEY = 'eq.maps.pack.symbols'
const SYMBOLS = onOffStore(PACK_SYMBOLS_KEY, true, listeners)
export const loadPackSymbols = SYMBOLS.load
export const savePackSymbols = SYMBOLS.save

export const loadPackKinds = (): MarkerKind[] => MARKER_KINDS.filter((k) => STORES[k].load())
export const savePackKind = (kind: MarkerKind, on: boolean): void => {
  STORES[kind].save(on)
}
export function resetPackChoices(): void {
  SYMBOLS.save(true)
  for (const k of MARKER_KINDS) STORES[k].save(PACK_STYLES[k].off !== true)
}

export const sameChoices = (a: PackChoices, b: PackChoices): boolean => a.symbols === b.symbols && a.kinds.length === b.kinds.length && a.kinds.every((k) => b.kinds.includes(k))
export const isDefaultChoices = (c: PackChoices): boolean => sameChoices(c, { kinds: DEFAULT_KINDS, symbols: true })

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const stamp = (): string => loadPackKinds().join(',')

/** The choices, live, the kinds in the table's order. `kinds` keeps its identity while only the symbols change. */
export function usePackChoices(): PackChoices {
  const now = useSyncExternalStore(subscribe, stamp)
  const symbols = SYMBOLS.use()
  const kinds = useMemo(() => MARKER_KINDS.filter((k) => now.split(',').includes(k)), [now])
  return useMemo(() => ({ kinds, symbols }), [kinds, symbols])
}
