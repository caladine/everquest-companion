// maps/MapServiceChips.tsx — the Zone map's "Bankers", "Parcel vendors" and "Constructed Potential" switches and their icons (mapServices.ts). The same icon
// is on the chip, the map and the icon legend (owner, 2026-12-27: "For the app can be an envelope icon for the parcel").

import type { JSX } from 'react'
import MailIcon from '@mui/icons-material/Mail'
import PaidIcon from '@mui/icons-material/Paid'
import ViewInArIcon from '@mui/icons-material/ViewInAr'
import { PARCEL_SERVICE } from '@shared/parcelVendors'
import { CONSTRUCT } from '@shared/townServices'
import { FilterChip } from '../../components/FilterChip'
import { MAP_SERVICES, SERVICE_STORES, useServiceRows, type MapService } from './mapServices'

/** Apart from the mobs' amber, the wish list's green and the ports' blue. */
export const SERVICE_COLOR: Readonly<Record<MapService, string>> = { banker: '#ffe57f', parcel: '#ffffff', construct: '#ce93d8' }
export const SERVICE_PX = 16

const ICONS = { banker: PaidIcon, parcel: MailIcon, construct: ViewInArIcon } as const

export function ServiceGlyph({ service, color = SERVICE_COLOR[service] }: { service: MapService; color?: string }): JSX.Element {
  const Icon = ICONS[service]
  return <Icon style={{ display: 'block', width: SERVICE_PX, height: SERVICE_PX, color, filter: 'drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000)' }} />
}

const LABEL: Readonly<Record<MapService, string>> = { banker: 'Bankers', parcel: 'Parcel vendors', construct: CONSTRUCT }
const TITLE: Readonly<Record<MapService, string>> = {
  banker: 'Mark the bankers of this zone. The number is how many have a known spot.',
  parcel: `${PARCEL_SERVICE}: mark who takes parcels in this zone. The number is how many have a known spot.`,
  construct: 'Trades two motes or fragments for one of the next tier. The number is how many have a known spot.'
}

function ServiceChip({ service, count }: { service: MapService; count: number }): JSX.Element {
  const on = SERVICE_STORES[service].use()
  const Icon = ICONS[service]
  return <FilterChip label={LABEL[service]} count={count} on={on} onChange={SERVICE_STORES[service].save} title={TITLE[service]} testId={`maps-show-${service}`} icon={<Icon />} />
}

export function MapServiceChips({ zoneName }: { zoneName: string | null }): JSX.Element {
  const rows = useServiceRows(zoneName)
  return (
    <>
      {MAP_SERVICES.map((s) => (
        <ServiceChip key={s} service={s} count={rows[s].length} />
      ))}
    </>
  )
}
