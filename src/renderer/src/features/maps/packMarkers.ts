// maps/packMarkers.ts — every zone's marks for the in-game map pack (Cartographer.tsx), from what the Zone view draws:
// the succor point, the port landings and the voidling (shared/mapMarkers.ts) and the pane's own mob rows
// (`paneMobRows`), so the pack and the app's map cannot disagree about a place or about which mobs are in era. Pure,
// node-tested.
//
// AN NPC CAN BE SEVERAL KINDS (a merchant who gives a quest), AND IS SHOWN AS THE FIRST OF THEM THAT IS SWITCHED ON, so
// switching quest NPCs off does not take the merchant away. ONE THE PLAYER PICKED BY NAME (packPicks.ts) is shown as a pick, whatever
// else it is, even with all its kinds off. "Named" is the app's one named rule (`isNamed`, the Zone
// map's "Named only") and "unnamed" its article rule (`isCommonMob`, "Hide unnamed"): nothing is judged here.

import type { ClassAbbr } from '@shared/classCombo'
import type { MobEntry, QuestEntry } from '@shared/types'
import type { ZonePort } from '@shared/zoneTravel'
import type { VoidlingSpot } from '@shared/voidlings'
import type { EraAsk } from '../../../../shared/eraView'
import {
  MARKER_KINDS,
  PACK_LAYERS,
  PACK_STYLES,
  PORT_KIND,
  constructMarkers,
  noCounts,
  portLandings,
  succorMarker,
  voidlingMarker,
  type MapMarker,
  type MarkerKind,
  type PackCounts,
  type PackLayer,
  type PackZone
} from '../../../../shared/mapMarkers'
import { isCommonMob } from '../../../../shared/mobNames'
import { ALL_ZONES, TOWNS, TOWN_ZONES, isOnAt, kindsAt, type PackLevel, type PackWanted } from '../../../../shared/packLevels'
import { parcelVendor } from '../../../../shared/parcelVendors'
import { BANKER_CLASS, NO_BANKERS, isBanker } from '../../../../shared/townServices'
import { isNamed } from '../../../../shared/planner/itemSupply'
import { voidlingsByStem } from '../../../../shared/voidlings'
import { ZONES } from '../../../../shared/zones'
import { paneMobRows, type MobPaneRow } from './mobPins'
import { NO_NARROW, QUEST_SCOPES, gmClasses, questIndex, questsFit, questsOf, type PackNarrow, type QuestFor, type QuestIndex, type QuestScope } from './packQuests'

export interface PackInput {
  catalog: MobEntry[]
  voidlings: readonly VoidlingSpot[]
  ports: readonly ZonePort[]
  quests: readonly QuestEntry[]
  /** the Maps tab's Era choice */
  era: EraAsk
  /** the bankers the player's own log named (logBankers.ts) */
  bankers?: ReadonlySet<string>
}

interface SourceRow {
  row: MobPaneRow
  /** what it can be shown as, first choice first */
  kinds: readonly MarkerKind[]
  /** whose the quests it is part of are, for one that can be a quest NPC */
  quests: readonly QuestFor[]
  /** the classes it trains */
  gm: readonly ClassAbbr[]
}

/** Everything the pack could hold, before the player's switches: worked out once, read on every switch. */
export interface PackSources {
  zones: { zone: string; name: string; fixed: MapMarker[]; rows: SourceRow[] }[]
  ports: readonly ZonePort[]
  /** the zones of the voidlings with no known spot */
  voidlingsNoSpot: string[]
  quests: QuestIndex
}

/** What the player asked for beside the kinds. */
export interface PackAsk {
  narrow?: PackNarrow
  /** the picked NPCs by wiki page, and what picked them (packPicks.ts) */
  picks?: ReadonlyMap<string, 'npc' | 'quest'>
}

/** More marks than this on one button in one zone is a crowd, worth a word when the player's own additions are among them. */
export const CROWDED = 80

export interface CrowdedZone {
  zone: string
  name: string
  layer: PackLayer
  marks: number
}

export interface PackMarkers {
  zones: PackZone[]
  /** by kind: the spots on the maps for one switched on, the spots it would add for one switched off */
  counts: PackCounts
  /** the same, zone by zone */
  byZone: ReadonlyMap<string, PackCounts>
  /** switched on, but with no spot to put on a map; `unsure`: NPCs of several zones, whose page does not say which one its spot is in */
  noSpot: { voidlings: number; ports: number; mobs: number; unsure: number }
  /** busiest first */
  crowded: CrowdedZone[]
}

const GUARD = /^(guard|sentry|sentinel|watchman|deputy)\s/i

/** A banker, a shopkeeper or a guildmaster; null for anyone else. The banker first: the wiki marks some of them merchants too. */
function townKind(m: MobEntry, bankers: ReadonlySet<string>): MarkerKind | null {
  if (isBanker(m, bankers)) return 'banker'
  if (m.merchant === true || m.class === 'Merchant') return 'merchant'
  return m.class?.startsWith('GM ') === true ? 'guildmaster' : null
}

function lootKind(m: MobEntry): MarkerKind | null {
  if (m.raidTarget === true) return 'named'
  if ((m.drops ?? []).length === 0) return null
  return isNamed(m.name) ? 'named' : 'other'
}

/** What an NPC can be shown as, first choice first; never empty. One who takes parcels is that first: few do, and only a player
 *  who wants them has the kind on. */
export const mobMarkerKinds = (m: MobEntry, givers: Pick<ReadonlyMap<string, unknown>, 'has'>, bankers = NO_BANKERS): MarkerKind[] =>
  parcelVendor(m) === null ? otherKinds(m, givers, bankers) : ['parcel', ...otherKinds(m, givers, bankers)]

function otherKinds(m: MobEntry, givers: Pick<ReadonlyMap<string, unknown>, 'has'>, bankers: ReadonlySet<string>): MarkerKind[] {
  const town = townKind(m, bankers)
  // "a gnome merchant" is a merchant first, and unnamed when merchants are off
  if (isCommonMob(m.name)) return [...(givers.has(m.name) ? (['quest'] as const) : []), ...(town === null ? [] : [town]), m.raidTarget === true ? 'named' : 'unnamed']
  const guard = town === null && GUARD.test(m.name)
  const kinds = [givers.has(m.name) ? 'quest' : null, town, guard ? 'guard' : null, lootKind(m), (m.relatedQuests ?? []).length > 0 ? 'quest' : null] as const
  const out = [...new Set(kinds.filter((k) => k !== null))]
  // a guard with loot is a guard: it is a mob only when guards are not what the player looks at, which nobody asked for
  const cut = guard ? out.slice(0, out.indexOf('guard') + 1) : out
  return cut.length === 0 ? ['townsfolk'] : cut
}

function mobLabel(row: MobPaneRow, kind: MarkerKind): string {
  if (kind === 'quest') return `${row.name} (quest)`
  if (kind === 'banker') return `${row.name} (${BANKER_CLASS})`
  if (kind === 'guildmaster') return `${row.name} (${row.entry.class ?? ''})`
  if (kind === 'parcel') return `${row.name} (${parcelVendor(row.entry) === 'likely' ? 'likely ' : ''}Parcels)`
  return PACK_STYLES[kind].layer === 2 && row.level !== undefined ? `${row.name} (${row.level})` : row.name
}

export function packSources({ catalog, voidlings, ports, quests, era, bankers }: PackInput): PackSources {
  const spots = voidlingsByStem(voidlings)
  const ix = questIndex(quests)
  const voidlingsNoSpot: string[] = []
  for (const v of voidlings) if (v.loc === undefined) voidlingsNoSpot.push(v.short ?? ALL_ZONES)
  return {
    ports,
    voidlingsNoSpot,
    quests: ix,
    zones: ZONES.map(({ short, name }) => {
      const fixed: MapMarker[] = constructMarkers(short)
      for (const m of [succorMarker(short), voidlingMarker(spots.get(short))]) if (m !== null) fixed.push(m)
      return { zone: short, name, fixed, rows: paneMobRows(name, catalog, { era, commons: true }).map((row) => sourceRow(row, ix, bankers)) }
    })
  }
}

function sourceRow(row: MobPaneRow, ix: QuestIndex, bankers?: ReadonlySet<string>): SourceRow {
  const kinds = mobMarkerKinds(row.entry, ix.byGiver, bankers)
  return { row, kinds, quests: kinds.includes('quest') ? questsOf(row.entry, ix) : [], gm: kinds.includes('guildmaster') ? gmClasses(row.entry) : [] }
}

type Zone = PackSources['zones'][number]

/** The kinds switched on in a zone. */
type OnIn = (zone: string) => ReadonlySet<MarkerKind>

/** The ports of the kinds switched on where they land, and how many of them state no landing. */
function portsOn(ports: readonly ZonePort[], onIn: OnIn): { ports: ZonePort[]; noSpot: number } {
  const out: { ports: ZonePort[]; noSpot: number } = { ports: [], noSpot: 0 }
  for (const p of ports) {
    if (!onIn(p.zone).has(PORT_KIND[p.via])) continue
    out.ports.push(p)
    if (p.at === undefined) out.noSpot += 1
  }
  return out
}

/** Every place mark the zone could have, counted by kind. */
function countPlaces({ zone, fixed }: Zone, ports: readonly ZonePort[], counts: PackCounts): void {
  for (const m of [...portLandings(ports, zone).map((l) => l.marker), ...fixed]) for (const k of [m.kind, ...(m.also ?? [])]) counts[k] += 1
}

/** The kinds of the row the player's class limits leave: a quest NPC with no quest of the class can still be a merchant. */
function kindsLeft({ kinds, quests, gm }: SourceRow, { questClasses, questScope, gmClasses: trains }: PackNarrow): readonly MarkerKind[] {
  if (questClasses.length === 0 && trains.length === 0) return kinds
  return kinds.filter((k) => {
    if (k === 'quest') return questsFit(quests, questClasses, questScope)
    return k !== 'guildmaster' || trains.length === 0 || gm.some((c) => trains.includes(c))
  })
}

/** How many spots of quest NPCs each reading of "a quest of these classes" leaves, all zones. */
export function questScopeCounts(src: PackSources, classes: readonly ClassAbbr[]): Record<QuestScope, number> {
  const out = { only: 0, shared: 0, open: 0 }
  for (const { row, quests } of src.zones.flatMap((z) => z.rows.filter((r) => r.kinds.includes('quest')))) {
    for (const s of QUEST_SCOPES) if (questsFit(quests, classes, s)) out[s] += row.pins.length
  }
  return out
}

/** The mob rows' share of one run: what is on, and where the numbers go. */
interface MobAsk {
  on: ReadonlySet<MarkerKind>
  narrow: PackNarrow
  picks: ReadonlyMap<string, 'npc' | 'quest'>
  counts: PackCounts
  lost: Map<string, boolean>
}

const pinMarks = (row: MobPaneRow, kind: MarkerKind, label: string): MapMarker[] => row.pins.map(({ x, y, z }) => ({ kind, x, y, ...(z === undefined ? {} : { z }), label }))

/** The zone's mob rows as marks, each counted under the kind it is shown as, or could be. A pick is drawn as one, whatever else it is. */
function mobMarkers(rows: readonly SourceRow[], { on, narrow, picks, counts, lost }: MobAsk): MapMarker[] {
  const marks: MapMarker[] = []
  for (const source of rows) {
    const { row } = source
    const picked = picks.get(row.id)
    if (picked !== undefined) {
      counts.pick += row.pins.length
      if (on.has('pick')) {
        marks.push(...pinMarks(row, 'pick', mobLabel(row, picked === 'quest' ? 'quest' : source.kinds[0])))
        continue
      }
    }
    const kinds = kindsLeft(source, narrow)
    const at = kinds.findIndex((k) => on.has(k))
    for (const k of at < 0 ? kinds : kinds.slice(0, at + 1)) counts[k] += row.pins.length
    if (at < 0) continue
    if (row.pins.length === 0) lost.set(row.id, row.unattributable)
    marks.push(...pinMarks(row, kinds[at], mobLabel(row, kinds[at])))
  }
  return marks
}

/** The places magic puts you (`ports`: those switched on), and the voidling: one mark each. */
function placeMarkers({ zone, fixed }: Zone, ports: readonly ZonePort[], on: ReadonlySet<MarkerKind>): MapMarker[] {
  const marks = portLandings(ports, zone).map((l) => l.marker)
  for (const m of fixed) if (on.has(m.kind)) marks.push(m)
  return marks
}

/** Only a button the player added a default-off kind to: the default choice is ours, not news to them. */
function crowdedIn({ zone, name }: Zone, markers: readonly MapMarker[]): CrowdedZone[] {
  const out: CrowdedZone[] = []
  for (const layer of PACK_LAYERS) {
    const spots = new Set<string>()
    let added = false
    for (const { kind, x, y } of markers) {
      if (PACK_STYLES[kind].layer !== layer) continue
      spots.add(`${String(Math.round(x))},${String(Math.round(y))}`)
      added ||= PACK_STYLES[kind].off === true
    }
    if (added && spots.size > CROWDED) out.push({ zone, name, layer, marks: spots.size })
  }
  return out
}

const NO_COUNTS = noCounts()
const NO_PICKS: ReadonlyMap<string, 'npc' | 'quest'> = new Map()

/** The marks for the kinds switched on: the same ones everywhere, or each zone's own (`PackWanted`). */
export function packMarkers(src: PackSources, want: readonly MarkerKind[] | PackWanted, { narrow = NO_NARROW, picks = NO_PICKS }: PackAsk = {}): PackMarkers {
  const wanted: PackWanted = 'kinds' in want ? want : { kinds: want }
  const known = new Map<string, ReadonlySet<MarkerKind>>()
  const onIn: OnIn = (zone) => {
    const on = known.get(zone) ?? new Set(kindsAt(wanted, zone))
    known.set(zone, on)
    return on
  }
  const mine = portsOn(src.ports, onIn)
  const byZone = new Map<string, PackCounts>()
  const out: PackMarkers = {
    zones: [],
    counts: noCounts(),
    byZone,
    noSpot: { voidlings: src.voidlingsNoSpot.filter((z) => onIn(z).has('voidling')).length, ports: mine.noSpot, mobs: 0, unsure: 0 },
    crowded: []
  }
  // by page: an NPC of three zones is a row in each
  const lost = new Map<string, boolean>()
  for (const z of src.zones) {
    const counts = noCounts()
    const on = onIn(z.zone)
    countPlaces(z, src.ports, counts)
    const markers = [...placeMarkers(z, mine.ports, on), ...mobMarkers(z.rows, { on, narrow, picks, counts, lost })]
    byZone.set(z.zone, counts)
    for (const k of MARKER_KINDS) out.counts[k] += counts[k]
    if (markers.length === 0) continue
    out.zones.push({ zone: z.zone, markers })
    out.crowded.push(...crowdedIn(z, markers))
  }
  for (const unsure of lost.values()) out.noSpot[unsure ? 'unsure' : 'mobs'] += 1
  out.crowded.sort((a, b) => b.marks - a.marks)
  return out
}

/**
 * The numbers beside a level's switches: the places in the zones the switch decides, so on the maps for one that is on, and to come for
 * one that is off. A zone that is the other way by a choice of its own is not counted.
 */
export function countsAt({ byZone }: Pick<PackMarkers, 'byZone'>, want: PackWanted, level: PackLevel, zoneLines: Readonly<Record<string, number>>): PackCounts {
  const out = noCounts()
  const zones = level === ALL_ZONES ? new Set([...byZone.keys(), ...Object.keys(zoneLines)]) : level === TOWNS ? TOWN_ZONES : [level]
  for (const zone of zones) {
    const counts = { ...(byZone.get(zone) ?? NO_COUNTS), zoneline: (zoneLines as Partial<Record<string, number>>)[zone] ?? 0 }
    for (const k of MARKER_KINDS) {
      if (isOnAt(want, zone, k) === isOnAt(want, level, k)) out[k] += counts[k]
    }
  }
  return out
}

/** Counted up when the app draws the same marks in another way, so an earlier pack shows as out of date. 2: labels make room for each
 *  other. 3: a coin for bankers. 4: smaller symbols, an envelope, labels above their mark, the services on button 1.
 *  5: a line to a label leans to one side. 6: names spread to where they run into the fewest others. */
const DRAWING = 6

/** A short stamp of the marks (FNV-1a over their text), kept with the pack: another stamp means the app now knows other marks. */
export function packKey(zones: readonly PackZone[]): string {
  let h = 0x811c9dc5
  const text = JSON.stringify(zones)
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return `${String(DRAWING)}-${String(text.length)}-${(h >>> 0).toString(16)}`
}
