// maps/packPresetList.ts — the five starting points of the in-game maps' choices (Cartographer). A starting point sets every kind,
// and always shows the player's own picks: after "Only" they would else stay off unseen. Pure.

import { DEFAULT_KINDS, MARKER_KINDS, type MarkerKind } from '../../../../shared/mapMarkers'
import { ALL_ZONES, START_LEVELS, kindsAt, type PackLevel } from '../../../../shared/packLevels'
import type { PackMix } from './packChoices'

export type PresetId = 'standard' | 'travel' | 'hunting' | 'town' | 'all'

export interface PackPreset {
  id: PresetId
  name: string
  kinds: readonly MarkerKind[]
  /** what it switches on, in words */
  says: string
}

const NOT_PICK = (k: MarkerKind): boolean => k !== 'pick'

export const PACK_PRESETS: readonly PackPreset[] = [
  { id: 'standard', name: 'Standard', kinds: DEFAULT_KINDS.filter(NOT_PICK), says: 'Every kind except parcel vendors, unnamed mobs, guards and townsfolk. This is what the app starts with.' },
  { id: 'travel', name: 'Travel', kinds: ['zoneline', 'succor', 'druidPort', 'wizardPort', 'itemPort'], says: 'Zone lines, succor points, druid, wizard and item ports.' },
  { id: 'hunting', name: 'Hunting', kinds: ['zoneline', 'succor', 'voidling', 'named', 'other'], says: 'Named mobs, other mobs, voidlings, zone lines and succor points.' },
  { id: 'town', name: 'Town', kinds: ['zoneline', 'quest', 'merchant', 'banker', 'parcel', 'construct', 'guildmaster'], says: 'Quest NPCs, merchants, bankers, parcel vendors, Constructed Potentials, guildmasters and zone lines.' },
  { id: 'all', name: 'Everything', kinds: MARKER_KINDS.filter(NOT_PICK), says: 'Every kind, also unnamed mobs, guards and townsfolk. Towns get crowded.' }
]

/** The kinds a starting point stands for at a level: Standard is what the app starts with there, so in Towns it has no merchants. */
const kindsOf = (p: PackPreset, level: PackLevel): readonly MarkerKind[] => (p.id === 'standard' ? kindsAt({ kinds: p.kinds, levels: START_LEVELS }, level) : p.kinds)

/** Does the start have something apart at this level: Towns, or one town? */
const startsApart = (level: PackLevel): boolean => PACK_PRESETS[0].kinds.length !== kindsOf(PACK_PRESETS[0], level).length

/** What a starting point switches on at a level, in words. */
export const presetSays = (p: PackPreset, level: PackLevel): string => (p.id === 'standard' && startsApart(level) ? 'Every kind except merchants, parcel vendors, unnamed mobs, guards and townsfolk. Towns start with this.' : p.says)

/** The starting point the kinds are now, or undefined for the player's own mix. A class limit makes it their own. */
export function presetOf({ kinds, narrow }: Pick<PackMix, 'kinds' | 'narrow'>, level: PackLevel = ALL_ZONES): PackPreset | undefined {
  if (narrow.questClasses.length > 0 || narrow.gmClasses.length > 0) return undefined
  const on = kinds.filter(NOT_PICK)
  return PACK_PRESETS.find((p) => kindsOf(p, level).length === on.length && kindsOf(p, level).every((k) => on.includes(k)))
}

/** The kinds of a starting point, and the player's picks. */
export const presetKinds = (p: PackPreset, level: PackLevel = ALL_ZONES): MarkerKind[] => MARKER_KINDS.filter((k) => k === 'pick' || kindsOf(p, level).includes(k))
