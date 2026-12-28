// maps/packChoices.ts — what the player wants in the in-game map pack (owner, 2026-12-27: "They should be able to exclude or
// include as they want", "maybe only bankers, or only the monk quest npcs"): which kinds, the class limits, and their own picks.
//
// ALL OF IT IS PER INSTALL, not per character: every character reads the one maps folder of the game, so a list a character
// switch changed would leave the maps in game out of date each time.
//
// One stored switch a kind (onOffStore.ts), its default the shared table's (mapMarkers.ts PACK_STYLES), so nothing stored, or
// something unreadable, is the default. That is All zones; Towns and single zones store only what they have apart from it
// (shared/packLevels.ts), so All zones never writes over them.
// THE START IS NOT "NOTHING APART": a player who never chose a kind anywhere starts with merchants off in Towns (START_LEVELS). Every
// change of kinds writes the levels down whole, also when none is left ('{"towns":{},"zones":{}}'), so the start never comes back over
// a choice. A player who had chosen kinds before there was a start (no levels stored, a kind stored) has nothing apart, as before.
// The class limits, the picks and the symbols are for all zones. The Zone map's own switches (Hide unnamed, Named only) are its own: these never move them.

import { useMemo, useSyncExternalStore } from 'react'
import type { ClassAbbr } from '@shared/classCombo'
import { ALL_ZONES, NO_LEVELS, START_LEVELS, kindsAt, ownChoices, ownFor, ownWith, parseLevels, sameWanted, withOwn, type KindChoices, type PackLevel, type PackLevels } from '../../../../shared/packLevels'
import type { MapLook } from '../../../../shared/mapInk'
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

/** The kinds and the look, which the pack's mark file keeps too: `kinds` in all zones, `levels` what Towns and single zones have apart. */
export type PackChoices = Readonly<Pick<PackMade, 'symbols' | 'levels'> & { kinds: readonly MarkerKind[] }>
/** Everything one press can change at once, and Undo brings back. */
export type PackMix = PackChoices & { readonly narrow: PackNarrow; readonly levels: PackLevels }

/** Draw the symbols of the kinds that have one (PACK_STYLES `shape`). */
export const PACK_SYMBOLS_KEY = 'eq.maps.pack.symbols'
const SYMBOLS = onOffStore(PACK_SYMBOLS_KEY, true, listeners)
export const loadPackSymbols = SYMBOLS.load
export const savePackSymbols = SYMBOLS.save

/** Which of the two sets the page is about: the one for the game's light map window, or the dark one. Not a choice of the mix: each set is
 *  a folder of its own, so no starting point, reset or Undo moves it. */
export const PACK_DARK_KEY = 'eq.maps.pack.dark'
const DARK = onOffStore(PACK_DARK_KEY, false, listeners)
export const loadPackLook = (): MapLook => (DARK.load() ? 'dark' : 'light')
export const savePackLook = (look: MapLook): void => DARK.save(look === 'dark')
export const usePackLook = (): MapLook => (DARK.use() ? 'dark' : 'light')

export const loadPackKinds = (): MarkerKind[] => MARKER_KINDS.filter((k) => STORES[k].load())
/** Switch one kind at one level; the others keep their own. */
export function savePackKind(kind: MarkerKind, on: boolean, level: PackLevel = ALL_ZONES): void {
  if (level === ALL_ZONES) {
    keepLevels()
    STORES[kind].save(on)
  } else savePackLevels(withOwn(loadPackLevels(), level, ownWith(loadWanted(), { level, kind, on })))
}

export const sameChoices = (a: PackChoices, b: PackChoices): boolean => a.symbols === b.symbols && sameWanted(a, b)
export const isDefaultChoices = (c: PackChoices): boolean => sameChoices(c, { kinds: DEFAULT_KINDS, symbols: true, levels: START_LEVELS })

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
export const PACK_LEVELS_KEY = 'eq.maps.pack.levels'
const LEVELS = textStore(PACK_LEVELS_KEY)

export function loadPackLevels(): PackLevels {
  const text = LEVELS.load()
  if (text === '') return MARKER_KINDS.every((k) => STORES[k].load() === DEFAULT_KINDS.includes(k)) ? START_LEVELS : NO_LEVELS
  try {
    return parseLevels(JSON.parse(text))
  } catch {
    return NO_LEVELS
  }
}
const savePackLevels = (levels: PackLevels): void => LEVELS.save(JSON.stringify(levels))
/** Before a kind changes in all zones: write down what Towns and the zones have now, which else would follow from the kinds. */
const keepLevels = (): void => savePackLevels(loadPackLevels())
const loadWanted = (): { kinds: MarkerKind[]; levels: PackLevels } => ({ kinds: loadPackKinds(), levels: loadPackLevels() })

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

/** What is for all zones: Towns and the single zones are not part of it, so no press on all of them touches theirs. */
type AllZones = Omit<PackMix, 'levels'>
const loadMix = (): AllZones => ({ kinds: loadPackKinds(), symbols: SYMBOLS.load(), narrow: loadPackNarrow() })

function saveMix({ kinds, symbols, narrow }: AllZones): void {
  keepLevels()
  for (const k of MARKER_KINDS) STORES[k].save(kinds.includes(k))
  SYMBOLS.save(symbols)
  savePackNarrow(narrow)
}

/** The last press that changed several things: where (`level`; null for every level under All zones), and the
 *  way back, which puts back only that. This session's only. */
export interface PackUndo {
  readonly level: PackLevel | null
  readonly back: () => void
}
let undo: PackUndo | null = null

function remember(level: PackLevel | null, back: () => void): void {
  undo = { level, back }
}

/** Change what is for all zones at once (a starting point, "Only"). */
export function changePackMix(next: Partial<AllZones>): void {
  const now = loadMix()
  remember(ALL_ZONES, () => saveMix(now))
  saveMix({ ...now, ...next })
  tell()
}

/** One level's own choices, whole, with the way back to those it had. */
function changeOwn(level: PackLevel, own: KindChoices): void {
  const levels = loadPackLevels()
  const had = ownChoices({ kinds: [], levels }, level)
  remember(level, () => savePackLevels(withOwn(loadPackLevels(), level, had)))
  savePackLevels(withOwn(levels, level, own))
}

/** These kinds and no others, at one level. In all zones the class limits go with them (`narrow`). */
export function savePackKindsAt(level: PackLevel, kinds: readonly MarkerKind[], narrow?: PackNarrow): void {
  if (level === ALL_ZONES) changePackMix({ kinds, ...(narrow && { narrow }) })
  else changeOwn(level, ownFor(loadWanted(), level, kinds))
}
/** One kind off at one level, with a way back: the press under a crowded map. */
export const turnOffPackKind = (level: PackLevel, kind: MarkerKind): void => savePackKindsAt(level, kindsAt(loadWanted(), level).filter((k) => k !== kind))

/** The level has no choice of its own any more. */
export const clearPackLevel = (level: PackLevel): void => changeOwn(level, {})
export function clearPackLevels(): void {
  const had = loadPackLevels()
  remember(null, () => savePackLevels(had))
  savePackLevels(NO_LEVELS)
}

export function undoPackMix(): void {
  const last = undo
  undo = null
  last?.back()
  tell()
}
/** All zones back to what the app ships: the kinds, the symbols, no class limit. The picks, and what Towns and single zones have apart,
 *  stay the player's. */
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
const levelStamp = (): string => JSON.stringify(loadPackLevels())
const listStamp = (): string => loadPackLists().join(',')

/** The choices, live, the kinds in the table's order. Each part keeps its identity while only another changes. */
export function usePackChoices(): PackMix {
  const now = useSyncExternalStore(subscribe, kindStamp)
  const limits = useSyncExternalStore(subscribe, narrowStamp)
  const apart = useSyncExternalStore(subscribe, levelStamp)
  const symbols = SYMBOLS.use()
  const kinds = useMemo(() => MARKER_KINDS.filter((k) => now.split(',').includes(k)), [now])
  const narrow = useMemo(() => JSON.parse(limits) as PackNarrow, [limits])
  const levels = useMemo(() => JSON.parse(apart) as PackLevels, [apart])
  return useMemo(() => ({ kinds, symbols, narrow, levels }), [kinds, symbols, narrow, levels])
}

/** The press Undo takes back; null for none. */
export const usePackUndo = (): PackUndo | null => useSyncExternalStore(subscribe, () => undo)

export function usePackPicks(): PackPick[] {
  const text = useSyncExternalStore(subscribe, PICKS.load)
  return useMemo(() => parsePicks(text || null), [text])
}

export function usePackLists(): PackList[] {
  const now = useSyncExternalStore(subscribe, listStamp)
  return useMemo(() => PACK_LISTS.filter((l) => now.split(',').includes(l)), [now])
}
