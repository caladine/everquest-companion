// maps/mapServices.ts — BANKERS, PARCEL VENDORS AND THE CONSTRUCTED POTENTIAL ON THE ZONE MAP (owner, 2026-12-27: "nice if our app
// zone maps included (optionally) bankers and also parcels vendor"; "nor the constructed potential"). A switch each, remembered. The
// first two start off, for the map marks those NPCs as mobs anyway; the third starts on, for its page names no zone and nothing else
// marks it. Pure but for the stores.
//
// ONE NPC, ONE MARK: a banker is a mob row like any other, so with the switch on its pin is drawn as a coin instead of a teardrop,
// never beside it; it takes the same hover, click, copy and track. IT STAYS WHILE THE LIST IS NARROWED (search, Named only, Raid /
// Normal, the panel closed): the player asked for the service, not for the mob list.

import { useMemo } from 'react'
import type { MobEntry } from '@shared/types'
import type { EraAsk } from '../../../../shared/eraView'
import { PARCEL_LIKELY, PARCEL_SERVICE, parcelVendor } from '../../../../shared/parcelVendors'
import type { MobCardNote } from '../../lib/hoverCards'
import { CONSTRUCT, CONSTRUCT_SERVICE, isBanker } from '../../../../shared/townServices'
import { constructMarkers } from '../../../../shared/mapMarkers'
import { zoneShortName } from '../../../../shared/zones'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { useLogBankers } from './logBankers'
import { paneMobRows, paneRow, pinsForRows, type MobPaneRow, type PlacedPin } from './mobPins'
import { onOffStore } from './onOffStore'
import { useMapsEra } from './useMapData'

export const MAP_SERVICES = ['banker', 'parcel', 'construct'] as const
export type MapService = (typeof MAP_SERVICES)[number]

export const SERVICE_STORES = {
  banker: onOffStore('eq.maps.showBankers', false),
  parcel: onOffStore('eq.maps.showParcels', false),
  construct: onOffStore('eq.maps.showConstructs', true)
} as const satisfies Record<MapService, unknown>

/** The zone's Constructed Potential as a row of its own: its page says "Various", so the zone's list never holds it. */
function constructRows(zoneName: string | null, catalog: MobEntry[]): MobPaneRow[] {
  const spots = constructMarkers((zoneName === null ? null : zoneShortName(zoneName)) ?? '')
  const entry = spots.length === 0 ? undefined : catalog.find((m) => m.name === CONSTRUCT)
  return entry === undefined ? [] : [{ ...paneRow(entry), pins: spots.map(({ x, y, z }) => ({ x, y, z })) }]
}

/** The zone's NPCs of one service, as the pane's own rows: the same ids, spots and era rule. `bankers`: those the player's log named. */
export function serviceRows(zoneName: string | null, catalog: MobEntry[], era: EraAsk, bankers?: ReadonlySet<string>): Record<MapService, MobPaneRow[]> {
  const rows = zoneName === null ? [] : paneMobRows(zoneName, catalog, { era, commons: true }).filter((r) => r.pins.length > 0)
  return { banker: rows.filter((r) => isBanker(r.entry, bankers)), parcel: rows.filter((r) => parcelVendor(r.entry) !== null), construct: constructRows(zoneName, catalog) }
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

/** For the mob card: what a Constructed Potential does, or the parcel service and how sure that is. */
export function serviceNote(row: MobPaneRow): MobCardNote | null {
  if (row.name === CONSTRUCT) return { label: 'Service:', text: CONSTRUCT_SERVICE, lines: [] }
  const how = parcelVendor(row.entry)
  return how === null ? null : { label: 'Service:', text: PARCEL_SERVICE, lines: how === 'likely' ? [PARCEL_LIKELY] : [] }
}

export function useServiceRows(zoneName: string | null): Record<MapService, MobPaneRow[]> {
  const era = useMapsEra()
  const bankers = useLogBankers()
  return useMemo(() => serviceRows(zoneName, MOB_CATALOG, era, bankers), [zoneName, era, bankers])
}

/** The services on the map of this zone now. */
export function useServicePins(zoneName: string | null): ServicePins {
  const rows = useServiceRows(zoneName)
  const banker = SERVICE_STORES.banker.use()
  const parcel = SERVICE_STORES.parcel.use()
  const construct = SERVICE_STORES.construct.use()
  return useMemo(() => servicePins(rows, (s) => ({ banker, parcel, construct })[s]), [rows, banker, parcel, construct])
}
