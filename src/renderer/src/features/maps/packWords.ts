// maps/packWords.ts — what the player reads about the in-game map pack (GenerateMaps.tsx): what was written, what was left
// out, and why nothing was. Pure, node-tested.

import { MARKER_KINDS, PACK_STYLES, type PackRefusal, type PackResult } from '../../../../shared/mapMarkers'
import type { PackMarkers } from './packMarkers'

type Written = Extract<PackResult, { ok: true }>

const many = (n: number, one: string, more: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`

/** "149 zones: 101 succor points, 34 port landings, ..." */
export function packSummary(r: Written): string {
  const kinds = MARKER_KINDS.filter((k) => r.counts[k] > 0).map((k) => many(r.counts[k], ...PACK_STYLES[k].words))
  return `${many(r.zones, 'zone', 'zones')}: ${kinds.join(', ')}.`
}

/** What is not on the maps, one line each; [] when all of it is. */
export function packLeftOut(r: Written, m: Pick<PackMarkers, 'noSpot' | 'townsfolk'>): string[] {
  const { voidlings, ports, mobs } = m.noSpot
  const none = [voidlings > 0 ? many(voidlings, 'voidling', 'voidlings') : '', ports > 0 ? many(ports, 'port', 'ports') : '', mobs > 0 ? many(mobs, 'NPC', 'NPCs') : ''].filter((t) => t !== '')
  const off = r.offMap + r.noMap
  return [
    ...(none.length > 0 ? [`No known spot: ${none.join(', ')}.`] : []),
    ...(m.townsfolk > 0 ? [`Left out to keep the maps readable: ${many(m.townsfolk, 'guard or townsperson', 'guards and townsfolk')}.`] : []),
    ...(off > 0 ? [`Outside the zone's map, or in a zone with no game map: ${many(off, 'mark', 'marks')}.`] : [])
  ]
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
