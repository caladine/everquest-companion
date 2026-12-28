// shared/packLevels.ts — WHICH KINDS OF MARK A ZONE OF THE IN-GAME MAPS SHOWS (owner, 2026-12-27: "What if they want merchants on
// for outside zones like east commons, but not for towns like Freeport ... defaults they can chose for all zones, ND they cn
// override settings per zone"). One rule for the writer, the preview and the switches. Pure.
//
// THREE LEVELS, THE MOST SPECIFIC WINS, KIND BY KIND: the zone's own choice, then Towns (for a town), then All zones. A level
// stores only the kinds it was told apart from the one above, so a later change above still reaches every other kind.
//
// A TOWN IS A CITY OF THE APP'S ZONE TABLE (`city` in zones.ts), the one the World map's City filter reads. No second list.

import { MARKER_KINDS, isMarkerKind, type MarkerKind } from './mapMarkers'
import type { ZoneShort } from './maps'
import { ZONES } from './zones'

/** What a level says of a kind; a kind it does not name follows the level above. */
export type KindChoices = Readonly<Partial<Record<MarkerKind, boolean>>>

/** The levels under All zones: only their own choices, and no zone without one. */
export interface PackLevels {
  readonly towns: KindChoices
  readonly zones: Readonly<Record<ZoneShort, KindChoices>>
}

export const NO_LEVELS: PackLevels = { towns: {}, zones: {} }
/** What the app starts with: merchants off in Towns, where their names crowd the map (owner, 2026-12-28), on everywhere else. It
 *  stands only until a player's first choice of kinds; what is stored or in a mark file without levels means NO_LEVELS. */
export const START_LEVELS: PackLevels = { towns: { merchant: false }, zones: {} }

/** `all`, `towns`, or a zone's map stem. */
export type PackLevel = ZoneShort
export const ALL_ZONES = 'all'
export const TOWNS = 'towns'

/** The kinds on in all zones, and the levels under it. */
export interface PackWanted {
  readonly kinds: readonly MarkerKind[]
  readonly levels?: PackLevels
}

export const TOWN_ZONES: ReadonlySet<ZoneShort> = new Set(ZONES.flatMap((z) => (z.city === true ? [z.short] : [])))
export const isTown = (zone: ZoneShort): boolean => TOWN_ZONES.has(zone)

/** The level a level follows; null for All zones. */
export function levelAbove(level: PackLevel): PackLevel | null {
  if (level === ALL_ZONES) return null
  return level !== TOWNS && isTown(level) ? TOWNS : ALL_ZONES
}

/** The level's own choices. */
export function ownChoices({ levels = NO_LEVELS }: PackWanted, level: PackLevel): KindChoices {
  return level === TOWNS ? levels.towns : ((levels.zones as Partial<PackLevels['zones']>)[level] ?? {})
}

/** Is the kind on at this level, or in this zone? */
export function isOnAt(want: PackWanted, level: PackLevel, kind: MarkerKind): boolean {
  const above = levelAbove(level)
  if (above === null) return want.kinds.includes(kind)
  return ownChoices(want, level)[kind] ?? isOnAt(want, above, kind)
}

/** Every kind on at this level, or in this zone, in the table's order. */
export const kindsAt = (want: PackWanted, level: PackLevel): MarkerKind[] => MARKER_KINDS.filter((k) => isOnAt(want, level, k))

/** The levels with one level's own choices replaced; none left takes the zone off the list. */
export function withOwn(levels: PackLevels, level: PackLevel, own: KindChoices): PackLevels {
  if (level === TOWNS) return { ...levels, towns: own }
  const zones = Object.fromEntries(Object.entries(levels.zones).filter(([z]) => z !== level))
  return { ...levels, zones: Object.keys(own).length === 0 ? zones : { ...zones, [level]: own } }
}

/** The level's own choices once these kinds, and no others, are on there: only what differs from the level above. */
export function ownFor(want: PackWanted, level: PackLevel, kinds: readonly MarkerKind[]): KindChoices {
  const above = levelAbove(level) ?? ALL_ZONES
  return Object.fromEntries(MARKER_KINDS.map((k) => [k, kinds.includes(k)] as const).filter(([k, on]) => on !== isOnAt(want, above, k)))
}

/** The level's own choices with one kind switched: one that is again as the level above is no choice of its own. */
export function ownWith(want: PackWanted, { level, kind, on }: { level: PackLevel; kind: MarkerKind; on: boolean }): KindChoices {
  const { [kind]: _was, ...rest } = ownChoices(want, level)
  return on === isOnAt(want, levelAbove(level) ?? ALL_ZONES, kind) ? rest : { ...rest, [kind]: on }
}

/** The places with choices of their own: Towns first, then the zones by stem. */
export const levelsWithOwn = ({ towns, zones }: PackLevels): PackLevel[] => [...(Object.keys(towns).length > 0 ? [TOWNS] : []), ...Object.keys(zones).sort()]

/** Do both ask for the same kinds in every zone? One choice stored in two ways is one choice. */
export function sameWanted(a: PackWanted, b: PackWanted): boolean {
  const stems = new Set([ALL_ZONES, ...ZONES.map((z) => z.short), ...Object.keys(a.levels?.zones ?? {}), ...Object.keys(b.levels?.zones ?? {})])
  return [...stems].every((z) => kindsAt(a, z).join() === kindsAt(b, z).join())
}

/** Where to switch a kind off for the good of one crowded zone: for a town all towns, and never every zone; the zone alone when the
 *  kind is its own choice there, or its own switches are the ones on the page. */
export function levelToQuiet(want: PackWanted, { zone, editing, kind }: { zone: ZoneShort; editing: PackLevel; kind: MarkerKind }): PackLevel {
  return isTown(zone) && editing !== zone && ownChoices(want, zone)[kind] === undefined ? TOWNS : zone
}

// ---- what comes from storage, a file or a window -----------------------------------------------------

/** A map stem; never a word every object has. */
const STEM = /^[a-z0-9][a-z0-9_-]{0,63}$/
const MAX_OWN = 1000

function parseChoices(raw: unknown): KindChoices {
  if (typeof raw !== 'object' || raw === null) return {}
  return Object.fromEntries(Object.entries(raw).filter(([k, on]) => isMarkerKind(k) && typeof on === 'boolean'))
}

/** The levels, each entry only when it is one: what cannot be read follows the level above. */
export function parseLevels(raw: unknown): PackLevels {
  const { towns, zones } = (raw ?? {}) as Partial<Record<keyof PackLevels, unknown>>
  const own = typeof zones === 'object' && zones !== null ? Object.entries(zones).slice(0, MAX_OWN) : []
  const read = own.flatMap(([zone, c]) => {
    const choices = parseChoices(c)
    return STEM.test(zone) && zone !== ALL_ZONES && zone !== TOWNS && Object.keys(choices).length > 0 ? [[zone, choices] as const] : []
  })
  return { towns: parseChoices(towns), zones: Object.fromEntries(read) }
}
