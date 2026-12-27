// maps/packWords.ts — what the player reads about the in-game map pack (Cartographer.tsx): what is on disk, what was written,
// what is left out, and why nothing was. Pure, node-tested.

import { MARKER_KINDS, PACK_STYLES, type PackCounts, type PackRefusal, type PackResult, type PackStatus } from '../../../../shared/mapMarkers'
import { sameChoices, type PackChoices } from './packChoices'
import type { CrowdedZone, PackMarkers } from './packMarkers'

type Written = Extract<PackResult, { ok: true }>

const many = (n: number, one: string, more: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`

/** "129 zones: 312 zone lines, 97 succor points, ..." */
export function packSummary(r: { zones: number; counts: PackCounts }): string {
  const kinds = MARKER_KINDS.filter((k) => r.counts[k] > 0).map((k) => many(r.counts[k], ...PACK_STYLES[k].words))
  return kinds.length === 0 ? `${many(r.zones, 'zone', 'zones')}, with no marks.` : `${many(r.zones, 'zone', 'zones')}: ${kinds.join(', ')}.`
}

/** The marks switched on that cannot be on a map, one line each; [] when all of them can. `r` is the run just made, if any. */
export function packLeftOut(m: Pick<PackMarkers, 'noSpot'>, r?: Pick<Written, 'offMap' | 'noMap'>): string[] {
  const { voidlings, ports, mobs } = m.noSpot
  const none = [voidlings > 0 ? many(voidlings, 'voidling', 'voidlings') : '', ports > 0 ? many(ports, 'port', 'ports') : '', mobs > 0 ? many(mobs, 'NPC', 'NPCs') : ''].filter((t) => t !== '')
  const off = r === undefined ? 0 : r.offMap + r.noMap
  return [
    ...(none.length > 0 ? [`No known spot: ${none.join(', ')}.`] : []),
    ...(off > 0 ? [`Outside the zone's map, or in a zone with no game map: ${many(off, 'mark', 'marks')}.`] : [])
  ]
}

/** Why the maps in game are not what a press would write now; '' when they are. */
export function packStale(status: PackStatus, choices: PackChoices, key: string): string {
  if (status.state !== 'ours') return ''
  const { made } = status
  if (made === undefined) return 'The last run did not finish. Regenerate to complete the maps.'
  if (!sameChoices(made, choices)) return 'Your choices differ from the maps in game. Regenerate to use them.'
  return made.key === undefined || made.key === '' || made.key === key ? '' : 'The marks changed since these maps were made. Regenerate to update them.'
}

/** The crowded zones as a caution; '' for none. */
export function packCrowded(zones: readonly CrowdedZone[]): string {
  if (zones.length === 0) return ''
  const shown = zones.slice(0, 3).map((z) => `${z.name} (${z.marks.toLocaleString('en-US')} on button ${String(z.layer)})`)
  return `Crowded with these choices: ${shown.join(', ')}${zones.length > 3 ? ` and ${String(zones.length - 3)} more` : ''}.`
}

/** Files the run did not write, as a warning; '' when it wrote them all. */
export function packTrouble(r: Written): string {
  const names = (files: readonly string[]): string => `${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${String(files.length - 5)} more` : ''}`
  return [
    r.failed.length > 0 ? `Could not write ${names(r.failed)}. Close the game's map window and generate again.` : '',
    r.kept.length > 0 ? `Changed outside the app, so left as they are: ${names(r.kept)}. Delete them to get new ones.` : ''
  ]
    .filter((t) => t !== '')
    .join(' ')
}

const REFUSED: Record<PackRefusal, string> = {
  'bad-request': 'The maps could not be put together. Restart the app and try again.',
  busy: 'The maps are being written already. Wait a moment.',
  'no-maps-folder': 'No maps folder was found in your EverQuest folder. Set your install folder in Preferences.',
  'no-game-maps': "The game's own maps were not found. Run the game's launcher once, then try again.",
  'foreign-folder': 'A folder of this name is there, and the app did not make it, so nothing was written. Rename or move it, then try again.',
  'no-permission': 'Windows did not let the app write in the maps folder. Check the folder is not read-only, then try again.',
  'write-failed': 'The maps could not all be written. Check the disk has room, then generate again.'
}

export const packRefused = (reason: PackRefusal): string => REFUSED[reason]
