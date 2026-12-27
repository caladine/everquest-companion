// shared/townServices.ts — BANKERS AND THE CONSTRUCTED POTENTIAL (owner, 2026-12-27, in New Sebilis Expedition: "i do not see banker
// or parcel on map, nor the constructed potential"). Beside the parcel vendors' list (parcelVendors.ts), read by the Zone map and the
// Cartographer alike. Pure.
//
// A BANKER is one by the wiki page (`class` "Banker"), by the list below, or by the player's own log (`learned`): the client names
// the service itself, `Targeted (Banker): Quartermaster Zevrex`. A page may call one a merchant as well; a banker is a banker first.
//
// A CONSTRUCTED POTENTIAL stands in many cities and its one wiki page says "Various", so its places are kept here, each from a /loc
// taken beside it. The wiki or a patch note puts one in Grobb, Halas, Kerra Isle and Surefall Glade too, with no position: on no map.

import type { EqLoc } from './mapLoc'
import { mobKey } from './mobKey'
import type { MobEntry } from './types'

export const BANKER_CLASS = 'Banker'

/** Named a banker by the client in a player's log, up to 2026-12-27: by its target line or "Welcome to my bank!". The zone is as the
 *  catalog writes it. The last three have no catalog page, so no spot yet. */
export const BANKERS: readonly { name: string; zone: string }[] = [
  { name: 'Donnel Ratsbome', zone: 'North Kaladim' },
  { name: 'Klok Rakra', zone: 'East Cabilis' },
  { name: 'Neuven F`Lok', zone: 'Lake Nerius' },
  { name: 'Peran Silverfield', zone: 'North Freeport' },
  { name: 'Quartermaster Zevrex', zone: 'New Sebilis Expedition' },
  { name: 'Sahana Heartlyn', zone: 'Erudin Palace' },
  { name: 'Sorn Copperhold', zone: 'South Qeynos' },
  { name: 'Ugoth', zone: 'Nektropos Undercrofts' },
  { name: 'Wick Ashfield', zone: 'Erudin Palace' },
  { name: 'a clockwork banker', zone: "Ak'Anon" },
  { name: 'a goblin banker', zone: 'Runnyeye Citadel' },
  { name: 'Chest', zone: 'Plane of Sky' },
  { name: 'Dar Banker Zlopps', zone: 'Rathe Mountains' },
  { name: 'Doug Jr', zone: 'EverQuest Legends Tutorial' }
]

const ZONE_OF = new Map(BANKERS.map((b) => [b.name, b.zone]))
export const NO_BANKERS: ReadonlySet<string> = new Set()

/** Is this NPC a banker? `learned`: the mob keys the player's own log named one. */
export function isBanker(m: Pick<MobEntry, 'name' | 'class' | 'zones'>, learned: ReadonlySet<string> = NO_BANKERS): boolean {
  if (m.class === BANKER_CLASS || learned.has(mobKey(m.name))) return true
  const zone = ZONE_OF.get(m.name)
  return zone !== undefined && m.zones?.includes(zone) === true
}

export const CONSTRUCT = 'Constructed Potential'
/** Its own words: "Give two motes, be ... Given one. Can condense up to Grand ... Potential into Ascendant Potential." */
export const CONSTRUCT_SERVICE = 'Give two motes or fragments of a tier, get one of the next, up to Ascendant'

/** Where one stands, by the zone's map stem, in /loc order: the player's own /loc within two seconds of hailing it. */
export const CONSTRUCT_SPOTS: Readonly<Partial<Record<string, readonly EqLoc[]>>> = {
  newsebexp: [{ ns: 319, ew: 104, z: -20 }]
}
