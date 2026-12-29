// maps/Cartographer.tsx — the Maps tab's Cartographer view (owner, 2026-12-27: "make this map feature a tab under maps called
// cartographer", "They should be able to exclude or include as they want", and of its redesign "I like after"). It writes the app's
// marks into the game as a map set of its own (main/maps/communityPack.ts).
//
// THE MAP IS THE PAGE AND THE CHOICES ARE ITS LEGEND. Wide, they stand side by side and the map stays in view; narrow, the map
// is on top and the choices scroll under it. The parts: PackPreview (the map), PackLevelPanel (which zones the choices are for), PackPresets (starting points), PackKinds (the switches), PackPickPanel (single mobs,
// NPCs and quests), PackStatusPanel (what is on disk). What they show comes from usePackData, what the player chose
// from packChoices.ts, and what is drawn from shared/packLabels.ts, which the writer uses too.

import { useMemo, useState, type JSX } from 'react'
import { Box, Link, Paper, Stack, Typography } from '@mui/material'
import type { MarkerKind, PackCounts, PackStatus } from '@shared/mapMarkers'
import { TOWN_ZONES, type PackLevel } from '../../../../shared/packLevels'
import { PackKinds, type PackKindsProps } from './PackKinds'
import { PackLevelPanel, type LevelPick } from './PackLevelPanel'
import { PackPickPanel } from './PackPickPanel'
import { PackPresets } from './PackPresets'
import { PackPreview, usePreviewZone } from './PackPreview'
import { GenerateButton, PackHelp, PackStatusPanel, canWrite } from './PackStatusPanel'
import { usePackLook } from './packChoices'
import { countsAt, type PackMarkers } from './packMarkers'
import { busiestZone } from './packPreviewData'
import { packCrowded, packLeftOut, packOther, packStale } from './packWords'
import { usePack, usePackData, type Pack, type PackData } from './usePackData'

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
/** A flex column, so what is for which zones can stay in view beside the switches: a sticky grid item cannot leave its own row. */
const CHOICES_SX = { order: 3, display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0, [WIDE]: { gridColumn: 1, gridRow: 1 } } as const
const STATUS_SX = { order: 4, [WIDE]: { gridColumn: '1 / -1', gridRow: 1 } } as const
const LEVEL_SX = { [WIDE]: { position: 'sticky', top: 0, zIndex: 3, bgcolor: 'background.default' } } as const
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
      on the game&apos;s own map window, as a map set you pick there. It has a folder of its own: the game&apos;s default maps and your other map sets
      are never changed. Every character uses the same maps, so these choices are for all of them. This is in beta: some names or
      places may be off.
    </Typography>
  )
}

/** The town to look at when the preview shows none: the fullest one. */
function useTown(marks: PackMarkers | null, zones: readonly string[]): string | null {
  return useMemo(() => busiestZone(marks?.zones ?? [], zones.filter((z) => TOWN_ZONES.has(z)))?.zone ?? null, [marks, zones])
}

/** The numbers beside the switches of a level; null until the marks and the game's zone lines are known. */
function useLevelCounts({ marks, choices }: PackData, level: PackLevel, zoneLines: PackStatus['zoneLines'] | undefined): PackCounts | null {
  return useMemo(() => (marks === null || zoneLines === undefined ? null : countsAt(marks, choices, level, zoneLines)), [marks, choices, level, zoneLines])
}

/** The level the switches are for: "this zone" is whatever zone the preview shows. */
const levelOf = (at: LevelPick, zone: string | null): PackLevel => (at === 'zone' ? (zone ?? 'all') : at)

export default function Cartographer({ onOpenZoneMap }: { onOpenZoneMap: () => void }): JSX.Element {
  const [lit, setLit] = useState<MarkerKind | null>(null)
  const [at, setAt] = useState<LevelPick>('all')
  const data = usePackData()
  const { choices, sources, ask, marks, key, ready } = data
  const preview = usePreviewZone(sources, choices, ask, lit)
  const level = levelOf(at, preview.zone)
  const look = usePackLook()
  const pack = usePack(look)
  const { status, result, busy, run } = pack
  const staleOf = (s: PackStatus | null): string => (s !== null && ready && !busy ? packStale(s, choices, key) : '')
  const stale = staleOf(status)
  const leftOut = marks === null ? [] : packLeftOut(marks, result?.ok === true && stale === '' ? result : undefined)
  const write = ready && marks !== null ? (): void => run(marks, choices) : undefined
  const counts = useLevelCounts(data, level, status?.zoneLines)
  const town = useTown(marks, preview.zones)
  const rows: PackKindsProps = { choices, level, sources, counts, here: preview.here, zone: preview.zone, onLit: setLit }
  return (
    <Box sx={{ minHeight: 0, overflowY: 'auto', pr: 0.5, containerType: 'inline-size', containerName: 'pack' }} data-testid="maps-cartographer">
      <Stack spacing={1.5}>
        <Intro onOpenZoneMap={onOpenZoneMap} />
        <Box sx={COLS_SX}>
          <Box sx={STATUS_SX}>
            <PackStatusPanel pack={pack} look={look} stale={stale} other={packOther(pack.other, look, staleOf(pack.other))} write={write} />
          </Box>
          <Box component="section" aria-label="Preview" sx={{ ...MAP_SX, [WIDE]: { ...MAP_SX[WIDE], ...BELOW_STATUS[WIDE] } }}>
            <PackPreview preview={preview} choices={choices} level={level} lit={lit} marks={marks} />
          </Box>
          <Box sx={{ ...CHOICES_SX, [WIDE]: { ...CHOICES_SX[WIDE], ...BELOW_STATUS[WIDE] } }}>
            <Box sx={LEVEL_SX}>
              <PackLevelPanel choices={choices} at={at} onAt={setAt} zone={preview.zone} onZone={preview.pick} town={town} />
            </Box>
            <PackPresets choices={choices} level={level} />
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
