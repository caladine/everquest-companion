// maps/Cartographer.tsx — the Maps tab's Cartographer view (owner, 2026-12-27: "make this map feature a tab under maps called
// cartographer", "They should be able to exclude or include as they want", and of its redesign "I like after"). It writes the app's
// marks into the game as a map set of its own (main/maps/communityPack.ts).
//
// THE MAP IS THE PAGE AND THE CHOICES ARE ITS LEGEND. Wide, they stand side by side and the map stays in view; narrow, the map
// is on top and the choices scroll under it. The parts: PackPreview (the map), PackPresets (starting points), PackKinds (the switches), PackPickPanel (single mobs,
// NPCs and quests), PackStatusPanel (what is on disk). What they show comes from usePackData, what the player chose
// from packChoices.ts, and what is drawn from shared/packLabels.ts, which the writer uses too.

import { useMemo, useState, type JSX } from 'react'
import { Box, Link, Paper, Stack, Typography } from '@mui/material'
import type { MarkerKind } from '@shared/mapMarkers'
import { PackKinds, type PackKindsProps } from './PackKinds'
import { PackPickPanel } from './PackPickPanel'
import { PackPresets } from './PackPresets'
import { PackPreview, usePreviewZone } from './PackPreview'
import { GenerateButton, PackHelp, PackStatusPanel, canWrite } from './PackStatusPanel'
import type { PackMarkers } from './packMarkers'
import { packCrowded, packLeftOut, packStale } from './packWords'
import { usePack, usePackData, type Pack } from './usePackData'

const WIDE = '@container pack (min-width: 900px)'

/** Narrow: one column, the map first. Wide: the choices left, the map right. */
const COLS_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 1.5,
  [WIDE]: { display: 'grid', gridTemplateColumns: '410px minmax(0, 1fr)', alignItems: 'start' }
} as const
/** Narrow: its parts are the column's own, so the map can stay on top of all of it. */
const MAP_SX = { display: 'contents', [WIDE]: { display: 'grid', gap: 1, gridColumn: 2, gridRow: 1, position: 'sticky', top: 0 } } as const
const CHOICES_SX = { order: 3, display: 'grid', gap: 1.5, gridTemplateColumns: 'minmax(0, 1fr)', [WIDE]: { gridColumn: 1, gridRow: 1 } } as const
const STATUS_SX = { order: 4, [WIDE]: { gridColumn: '1 / -1', gridRow: 1 } } as const
const BELOW_STATUS = { [WIDE]: { gridRow: 2 } } as const

/** The crowded zones, each a press away on the preview. */
function CrowdedZones({ marks, onZone }: { marks: PackMarkers; onZone: (zone: string) => void }): JSX.Element | null {
  const { crowded } = marks
  if (crowded.length === 0) return null
  return (
    <Typography variant="body2" component="div" sx={{ color: 'warning.main' }} data-testid="maps-pack-crowded">
      {packCrowded(crowded)}{' '}
      <Link component="button" variant="body2" onClick={() => onZone(crowded[0].zone)} sx={{ verticalAlign: 'baseline' }}>
        Show {crowded[0].name}
      </Link>
    </Typography>
  )
}

/** Narrow only: the button within reach while the panel is far down the page. */
function StickyGenerate({ pack, stale, write }: { pack: Pack; stale: string; write: (() => void) | undefined }): JSX.Element | null {
  const none = pack.status?.state === 'none'
  if (pack.busy || (!none && stale === '') || !canWrite(pack.status)) return null
  return (
    <Paper variant="outlined" sx={{ order: 5, position: 'sticky', bottom: 0, zIndex: 5, px: 1.5, py: 0.75, display: 'flex', alignItems: 'center', gap: 1, borderColor: 'primary.main', [WIDE]: { display: 'none' } }} data-testid="maps-pack-sticky">
      <Typography variant="body2" sx={{ flex: 1 }}>
        {none ? 'Not in the game yet.' : 'The maps in game are out of date.'}
      </Typography>
      <GenerateButton pack={pack} stale={stale} write={write} testid="maps-generate-sticky" />
    </Paper>
  )
}

function Intro({ onOpenZoneMap }: { onOpenZoneMap: () => void }): JSX.Element {
  return (
    <Typography variant="body2">
      Puts the marks of the{' '}
      <Link component="button" variant="body2" onClick={onOpenZoneMap} sx={{ verticalAlign: 'baseline' }} data-testid="maps-pack-zone-link">
        Zone map
      </Link>{' '}
      on the game&apos;s own map window, as a map set you pick there. It has a folder of its own, as Brewall&apos;s maps do: the game&apos;s default maps and your
      other map sets are never changed. Every character uses the same maps, so these choices are for all of them. This is in beta: some names or
      places may be off.
    </Typography>
  )
}

export default function Cartographer({ onOpenZoneMap }: { onOpenZoneMap: () => void }): JSX.Element {
  const [lit, setLit] = useState<MarkerKind | null>(null)
  const data = usePackData()
  const { choices, sources, ask, marks, key, ready } = data
  const preview = usePreviewZone(sources, choices, ask, lit)
  const pack = usePack()
  const { status, result, busy, run } = pack
  const stale = status !== null && ready && !busy ? packStale(status, choices, key) : ''
  const leftOut = marks === null ? [] : packLeftOut(marks, result?.ok === true && stale === '' ? result : undefined)
  const write = ready && marks !== null ? (): void => run(marks, choices) : undefined
  const zoneLines = status?.zoneLines
  const counts = useMemo(() => (marks === null || zoneLines === undefined ? null : { ...marks.counts, zoneline: zoneLines }), [marks, zoneLines])
  const rows: PackKindsProps = { choices, sources, counts, here: preview.here, onLit: setLit }
  return (
    <Box sx={{ minHeight: 0, overflowY: 'auto', pr: 0.5, containerType: 'inline-size', containerName: 'pack' }} data-testid="maps-cartographer">
      <Stack spacing={1.5}>
        <Intro onOpenZoneMap={onOpenZoneMap} />
        <Box sx={COLS_SX}>
          <Box sx={STATUS_SX}>
            <PackStatusPanel pack={pack} stale={stale} write={write} />
          </Box>
          <Box component="section" aria-label="Preview" sx={{ ...MAP_SX, [WIDE]: { ...MAP_SX[WIDE], ...BELOW_STATUS[WIDE] } }}>
            <PackPreview preview={preview} choices={choices} lit={lit} marks={marks} />
          </Box>
          <Box sx={{ ...CHOICES_SX, [WIDE]: { ...CHOICES_SX[WIDE], ...BELOW_STATUS[WIDE] } }}>
            <PackPresets choices={choices} />
            <PackPickPanel data={data} rows={rows} onZone={preview.pick} />
            <PackKinds {...rows} />
            {marks !== null && <CrowdedZones marks={marks} onZone={preview.pick} />}
            <PackHelp status={status} leftOut={leftOut} />
          </Box>
          <StickyGenerate pack={pack} stale={stale} write={write} />
        </Box>
      </Stack>
    </Box>
  )
}
