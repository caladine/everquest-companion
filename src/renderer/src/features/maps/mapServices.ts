// maps/mapServices.ts — BANKERS AND PARCEL VENDORS ON THE ZONE MAP (owner, 2026-12-27: "nice if our app zone maps included
// (optionally) bankers and also parcels vendor"). Two switches, off at first and remembered. Pure but for the stores.
//
// ONE NPC, ONE MARK: a banker is a mob row like any other, so with the switch on its pin is drawn as a coin instead of a teardrop,
// never beside it; it takes the same hover, click, copy and track. IT STAYS WHILE THE LIST IS NARROWED (search, Named only, Raid /
// Normal, the panel closed): the player asked for the service, not for the mob list.

import { useMemo } from 'react'
import type { MobEntry } from '@shared/types'
import type { EraAsk } from '../../../../shared/eraView'
import { PARCEL_LIKELY, PARCEL_SERVICE, parcelVendor } from '../../../../shared/parcelVendors'
import type { MobCardNote } from '../../lib/hoverCards'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { paneMobRows, pinsForRows, type MobPaneRow, type PlacedPin } from './mobPins'
import { onOffStore } from './onOffStore'
import { useMapsEra } from './useMapData'

export const MAP_SERVICES = ['banker', 'parcel'] as const
export type MapService = (typeof MAP_SERVICES)[number]

export const SERVICE_STORES = {
  banker: onOffStore('eq.maps.showBankers', false),
  parcel: onOffStore('eq.maps.showParcels', false)
} as const satisfies Record<MapService, unknown>

const HAS: Readonly<Record<MapService, (m: MobEntry) => boolean>> = {
  banker: (m) => m.class === 'Banker',
  parcel: (m) => parcelVendor(m) !== null
}

/** The zone's NPCs of one service, as the pane's own rows: the same ids, spots and era rule. */
export function serviceRows(zoneName: string | null, catalog: MobEntry[], era: EraAsk): Record<MapService, MobPaneRow[]> {
  const rows = zoneName === null ? [] : paneMobRows(zoneName, catalog, { era, commons: true })
  const of = (s: MapService): MobPaneRow[] => rows.filter((r) => r.pins.length > 0 && HAS[s](r.entry))
  return { banker: of('banker'), parcel: of('parcel') }
}

/** The pins of the services switched on, and which service each row is. */
export interface ServicePins {
  pins: PlacedPin[]
  kinds: ReadonlyMap<string, MapService>
}

export function servicePins(rows: Record<MapService, MobPaneRow[]>, on: (s: MapService) => boolean): ServicePins {
  const kinds = new Map<string, MapService>()
  const shown: MobPaneRow[] = []
  for (const s of MAP_SERVICES) {
    if (!on(s)) continue
    for (const r of rows[s]) {
      if (kinds.has(r.id)) continue
      kinds.set(r.id, s)
      shown.push(r)
    }
  }
  return { pins: pinsForRows(shown).pins, kinds }
}

/** The list's pins with the services' own: each NPC once. */
export const withServices = (pins: readonly PlacedPin[], services: ServicePins): readonly PlacedPin[] =>
  services.kinds.size === 0 ? pins : [...pins.filter((p) => !services.kinds.has(p.row.id)), ...services.pins]

/** For the mob card: the parcel service, for an NPC that has it, and how sure that is. */
export function serviceNote(row: MobPaneRow): MobCardNote | null {
  const how = parcelVendor(row.entry)
  return how === null ? null : { label: 'Service:', text: PARCEL_SERVICE, lines: how === 'likely' ? [PARCEL_LIKELY] : [] }
}

export function useServiceRows(zoneName: string | null): Record<MapService, MobPaneRow[]> {
  const era = useMapsEra()
  return useMemo(() => serviceRows(zoneName, MOB_CATALOG, era), [zoneName, era])
}

/** The services on the map of this zone now. */
export function useServicePins(zoneName: string | null): ServicePins {
  const rows = useServiceRows(zoneName)
  const banker = SERVICE_STORES.banker.use()
  const parcel = SERVICE_STORES.parcel.use()
  return useMemo(() => servicePins(rows, (s) => (s === 'banker' ? banker : parcel)), [rows, banker, parcel])
}
