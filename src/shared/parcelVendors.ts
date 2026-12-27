// shared/parcelVendors.ts — WHO TAKES AND HANDS OUT PARCELS (owner, 2026-12-27: "parcels vendor which is also the bazaar
// vendor"). The Zone map and the Cartographer both read this one list. Pure.
//
// AN NPC IS ONE BY ITS WIKI PAGE (`class` "Parcels Merchant"), or by the list below for those whose page does not say so. A page that
// gets the class joins by itself, and its row here can go. The list holds NAMES AND ZONES ONLY: where they stand is
// the catalog's, and one with no spot there is on no map. Never a spot from another author's map.
//
// THE SERVICE'S NAME is the client's own: its strings file calls the same NPC the parcel merchant and the "Auction House" merchant.

import type { MobEntry } from './types'

export const PARCEL_CLASS = 'Parcels Merchant'
export const PARCEL_SERVICE = 'Parcels and Auction House'
export const PARCEL_LIKELY = 'Likely, not confirmed in this game'

export interface ParcelVendor {
  name: string
  /** the zone as the catalog writes it */
  zone: string
  /** `log`: handed a parcel over in a player's log. `live`: marked as a parcel vendor in a map set made for live EverQuest, and nobody
   *  has checked it here. */
  from: 'log' | 'live'
}

const at = (from: ParcelVendor['from'], zone: string, ...names: string[]): ParcelVendor[] => names.map((name) => ({ name, zone, from }))

/** Checked against the catalog 2026-12-27: each is one NPC of its zone there. 35 more of the live names are in no catalog page: left out. */
export const PARCEL_VENDORS: readonly ParcelVendor[] = [
  // "<name> hands you the ... that was sent from ..."
  ...at('log', "Ak'Anon", 'Clockwork XXVD'),
  ...at('log', 'East Cabilis', 'Trooper Zishrin'),
  ...at('log', 'Lake Nerius', 'Yelayna'),
  ...at('log', 'New Sebilis Expedition', 'Klok Koglin'),
  ...at('live', "Ak'Anon", 'Zenrel Ottonoggin'),
  ...at('live', 'Erudin Palace', 'Sparlus Penfold', 'Sentinel Knox'),
  ...at('live', 'Greater Faydark', 'Guard Pinebramble'),
  // no spot in the catalog, so on no map yet
  ...at('live', 'South Kaladim', 'Guard Kanuf'),
  ...at('live', 'South Qeynos', 'Ren Pinemyer', 'Dun'),
  ...at('live', 'Rathe Mountains', 'Jeim'),
  ...at('live', 'Rivervale', 'Teelie Meegles', 'Deputy Heepo')
]

const BY_NAME = new Map(PARCEL_VENDORS.map((v) => [v.name, v]))

/** Does this NPC take parcels: `sure`, `likely`, or null for no word of it. */
export function parcelVendor(m: Pick<MobEntry, 'name' | 'class' | 'zones'>): 'sure' | 'likely' | null {
  if (m.class === PARCEL_CLASS) return 'sure'
  const v = BY_NAME.get(m.name)
  if (v === undefined || m.zones?.includes(v.zone) !== true) return null
  return v.from === 'log' ? 'sure' : 'likely'
}

/** What a hover says of the service; null for an NPC without it. */
export function parcelWords(m: Pick<MobEntry, 'name' | 'class' | 'zones'>): string | null {
  const how = parcelVendor(m)
  if (how === null) return null
  return how === 'sure' ? PARCEL_SERVICE : `${PARCEL_SERVICE}. ${PARCEL_LIKELY}`
}
