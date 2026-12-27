// maps/packChoices.ts — what the player wants in the in-game map pack (owner, 2026-12-27: "They should be able to exclude or
// include as they want", "maybe only bankers, or only the monk quest npcs"): which kinds, the class limits, and their own picks.
//
// ALL OF IT IS PER INSTALL, not per character: every character reads the one maps folder of the game, so a list a character
// switch changed would leave the maps in game out of date each time.
//
// One stored switch a kind (onOffStore.ts), its default the shared table's (mapMarkers.ts PACK_STYLES), so nothing stored, or
// something unreadable, is the default. The Zone map's own switches (Hide unnamed, Named only) are its own: these never move them.

import { useMemo, useSyncExternalStore } from 'react'
import type { ClassAbbr } from '@shared/classCombo'
import { DEFAULT_KINDS, MARKER_KINDS, PACK_STYLES, type MarkerKind, type PackMade } from '../../../../shared/mapMarkers'
import { QUEST_CLASS_OPTIONS } from '../../../../shared/quests/questBrowse'
import { onOffStore, type OnOffStore } from './onOffStore'
import { parsePicks, type PackPick } from './packPicks'
import { NO_NARROW, QUEST_SCOPES, type PackNarrow, type QuestScope } from './packQuests'

export const packChoiceKey = (kind: MarkerKind): string => `eq.maps.pack.${kind}`

const listeners = new Set<() => void>()
const tell = (): void => {
  for (const l of listeners) l()
}
const STORES = Object.fromEntries(MARKER_KINDS.map((k) => [k, onOffStore(packChoiceKey(k), PACK_STYLES[k].off !== true, listeners)])) as Record<MarkerKind, OnOffStore>

/** The kinds and the look, which the pack's mark file keeps too. */
export type PackChoices = Readonly<Pick<PackMade, 'symbols'> & { kinds: readonly MarkerKind[] }>
/** Everything one press can change at once, and Undo brings back. */
export type PackMix = PackChoices & { readonly narrow: PackNarrow }

/** Draw the symbols of the kinds that have one (PACK_STYLES `shape`). */
export const PACK_SYMBOLS_KEY = 'eq.maps.pack.symbols'
const SYMBOLS = onOffStore(PACK_SYMBOLS_KEY, true, listeners)
export const loadPackSymbols = SYMBOLS.load
export const savePackSymbols = SYMBOLS.save

export const loadPackKinds = (): MarkerKind[] => MARKER_KINDS.filter((k) => STORES[k].load())
export const savePackKind = (kind: MarkerKind, on: boolean): void => {
  STORES[kind].save(on)
}

export const sameChoices = (a: PackChoices, b: PackChoices): boolean => a.symbols === b.symbols && a.kinds.length === b.kinds.length && a.kinds.every((k) => b.kinds.includes(k))
export const isDefaultChoices = (c: PackChoices): boolean => sameChoices(c, { kinds: DEFAULT_KINDS, symbols: true })

// ---- text choices: the class limits and the picks -----------------------------------------------------

/** One stored text; '' stores nothing. The session's choice outlives a refused write, as onOffStore's does. */
function textStore(key: string): { load: () => string; save: (v: string) => void } {
  let chosen: string | null = null
  const load = (): string => {
    if (chosen !== null) return chosen
    try {
      return localStorage.getItem(key) ?? ''
    } catch {
      return ''
    }
  }
  const save = (v: string): void => {
    chosen = v
    try {
      if (v === '') localStorage.removeItem(key)
      else localStorage.setItem(key, v)
    } catch {
      // Storage refused: the choice still holds for this session.
    }
    tell()
  }
  return { load, save }
}

const QUEST_CLASSES = textStore('eq.maps.pack.questClasses')
const QUEST_SCOPE = textStore('eq.maps.pack.questScope')
const GM_CLASSES = textStore('eq.maps.pack.gmClasses')
const PICKS = textStore('eq.maps.pack.picks')

const classesIn = (text: string): ClassAbbr[] => QUEST_CLASS_OPTIONS.map((c) => c.abbr).filter((c) => text.split(' ').includes(c))
const scopeIn = (text: string): QuestScope => QUEST_SCOPES.find((s) => s === text) ?? NO_NARROW.questScope

export const loadPackNarrow = (): PackNarrow => ({ questClasses: classesIn(QUEST_CLASSES.load()), questScope: scopeIn(QUEST_SCOPE.load()), gmClasses: classesIn(GM_CLASSES.load()) })
export function savePackNarrow(n: Partial<PackNarrow>): void {
  if (n.questClasses !== undefined) QUEST_CLASSES.save(n.questClasses.join(' '))
  if (n.questScope !== undefined) QUEST_SCOPE.save(n.questScope === NO_NARROW.questScope ? '' : n.questScope)
  if (n.gmClasses !== undefined) GM_CLASSES.save(n.gmClasses.join(' '))
}

export const loadPackPicks = (): PackPick[] => parsePicks(PICKS.load() || null)
export const savePackPicks = (picks: readonly PackPick[]): void => {
  PICKS.save(picks.length === 0 ? '' : JSON.stringify(picks))
}

// ---- the player's own lists, taken whole ---------------------------------------------------------------

/** Lists kept elsewhere in the app that can go on the maps as they are: one switch each, off until asked for. */
export const PACK_LISTS = ['tracked', 'favorites', 'plan'] as const
export type PackList = (typeof PACK_LISTS)[number]
const LISTS = Object.fromEntries(PACK_LISTS.map((l) => [l, onOffStore(`eq.maps.pack.list.${l}`, false, listeners)])) as Record<PackList, OnOffStore>
export const loadPackLists = (): PackList[] => PACK_LISTS.filter((l) => LISTS[l].load())
export const savePackList = (list: PackList, on: boolean): void => {
  LISTS[list].save(on)
}

// ---- all at once, and back ------------------------------------------------------------------------------

const loadMix = (): PackMix => ({ kinds: loadPackKinds(), symbols: SYMBOLS.load(), narrow: loadPackNarrow() })

function saveMix({ kinds, symbols, narrow }: PackMix): void {
  for (const k of MARKER_KINDS) STORES[k].save(kinds.includes(k))
  SYMBOLS.save(symbols)
  savePackNarrow(narrow)
}

/** The mix the last press at once replaced: this session's only. */
let before: PackMix | null = null

/** Change the whole mix at once (a starting point, "Only"), keeping what it was for `undoPackMix`. */
export function changePackMix(next: Partial<PackMix>): void {
  const now = loadMix()
  before = now
  saveMix({ ...now, ...next })
  tell()
}
export function undoPackMix(): void {
  if (before === null) return
  const back = before
  before = null
  saveMix(back)
  tell()
}
/** Back to what the app ships: the kinds, the symbols, no class limit. The picks stay the player's. */
export function resetPackChoices(): void {
  changePackMix({ kinds: DEFAULT_KINDS, symbols: true, narrow: NO_NARROW })
}

// ---- live -------------------------------------------------------------------------------------------------

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const kindStamp = (): string => loadPackKinds().join(',')
const narrowStamp = (): string => JSON.stringify(loadPackNarrow())
const listStamp = (): string => loadPackLists().join(',')

/** The choices, live, the kinds in the table's order. Each part keeps its identity while only another changes. */
export function usePackChoices(): PackMix {
  const now = useSyncExternalStore(subscribe, kindStamp)
  const limits = useSyncExternalStore(subscribe, narrowStamp)
  const symbols = SYMBOLS.use()
  const kinds = useMemo(() => MARKER_KINDS.filter((k) => now.split(',').includes(k)), [now])
  const narrow = useMemo(() => JSON.parse(limits) as PackNarrow, [limits])
  return useMemo(() => ({ kinds, symbols, narrow }), [kinds, symbols, narrow])
}

/** Is there a mix to go back to? */
export const useCanUndoPack = (): boolean => useSyncExternalStore(subscribe, () => before !== null)

export function usePackPicks(): PackPick[] {
  const text = useSyncExternalStore(subscribe, PICKS.load)
  return useMemo(() => parsePicks(text || null), [text])
}

export function usePackLists(): PackList[] {
  const now = useSyncExternalStore(subscribe, listStamp)
  return useMemo(() => PACK_LISTS.filter((l) => now.split(',').includes(l)), [now])
}
