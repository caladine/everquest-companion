// maps/Cartographer.tsx — the Maps tab's Cartographer view (owner, 2026-12-27: "make this map feature a tab under maps called
// cartographer", "They should be able to exclude or include as they want"). It writes the app's marks into the game as a map
// set of its own (main/maps/communityPack.ts). What it says of the maps on disk comes from their own mark file, asked on
// every visit and after every run; the switches are packChoices.ts, the marks packMarkers.ts.

import { useCallback, useDeferredValue, useEffect, useMemo, useState, type JSX, type ReactNode } from 'react'
import { Alert, Box, Button, Link, Paper, Stack, Typography } from '@mui/material'
import {
  MARKER_KINDS,
  PACK_LAYERS,
  PACK_LAYER_WORDS,
  PACK_STYLES,
  type MarkerKind,
  type PackCounts,
  type PackLayer,
  type PackResult,
  type PackStatus
} from '@shared/mapMarkers'
import type { ZonePort } from '@shared/zoneTravel'
import { FilterChip, FilterChips } from '../../components/FilterChip'
import { FoldToggle } from '../../lib/FoldToggle'
import { formatDateTime } from '../../lib/formatDate'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { isDefaultChoices, resetPackChoices, savePackKind, savePackSymbols, usePackChoices, type PackChoices } from './packChoices'
import { packKey, packMarkers, packSources, type PackMarkers, type PackSources } from './packMarkers'
import { packCrowded, packKept, packLeftOut, packRefused, packSize, packStale, packSummary, packTrouble } from './packWords'
import { useMapsEra } from './useMapData'
import { useVoidlingSpots } from './useVoidlings'
import { watchZonePorts } from './zonePortsPull'

/** Everything the pack could hold; null until the ports and the quest givers are in. */
function usePackSources(): PackSources | null {
  const voidlings = useVoidlingSpots()
  const era = useMapsEra()
  const [ports, setPorts] = useState<readonly ZonePort[] | null>(null)
  const [givers, setGivers] = useState<ReadonlySet<string> | null>(null)
  useEffect(() => watchZonePorts(setPorts), [])
  useEffect(() => {
    let live = true
    void import('../../data/eqlegends/quests.json').then(({ default: raw }) => {
      if (live) setGivers(new Set((raw as { quests: { giver?: string }[] }).quests.flatMap((q) => q.giver ?? [])))
    })
    return () => {
      live = false
    }
  }, [])
  return useMemo(() => (ports === null || givers === null ? null : packSources({ catalog: MOB_CATALOG, voidlings, ports, givers, era })), [voidlings, era, ports, givers])
}

interface Pack {
  status: PackStatus | null
  result: PackResult | null
  busy: boolean
  run: (markers: PackMarkers, choices: PackChoices) => void
}

/** How often a run this view did not start is looked at, until it ends. */
const LOOK_AGAIN_MS = 1000

/** The pack on disk, and the press that writes it. A run goes on in the main process when the player leaves the tab. */
function usePack(): Pack {
  const [status, setStatus] = useState<PackStatus | null>(null)
  const [result, setResult] = useState<PackResult | null>(null)
  const [mine, setMine] = useState(false)
  const look = useCallback((): Promise<void> => window.eq.getMapPackStatus().then(setStatus, () => undefined), [])
  useEffect(() => void look(), [look])
  useEffect(() => {
    if (mine || status?.running !== true) return undefined
    const again = setTimeout(() => void look(), LOOK_AGAIN_MS)
    return () => {
      clearTimeout(again)
    }
  }, [mine, status, look])
  const run = (markers: PackMarkers, { kinds, symbols }: PackChoices): void => {
    setMine(true)
    void window.eq
      .generateMapPack({ zones: markers.zones, kinds: [...kinds], symbols, key: packKey(markers.zones) })
      .catch((): PackResult => ({ ok: false, reason: 'bad-request' }))
      .then(async (r) => {
        setResult(r)
        await look()
      })
      .finally(() => {
        setMine(false)
      })
  }
  return { status, result, busy: mine || status?.running === true, run }
}

const Quiet = ({ children, testid }: { children: ReactNode; testid?: string }): JSX.Element => (
  <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }} data-testid={testid}>
    {children}
  </Typography>
)

/** One row of the switches: its name, then its chips. */
function Labelled({ words, under, testid, children }: { words: string; under?: string; testid?: string; children: ReactNode }): JSX.Element {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr)', gap: 1, alignItems: 'center' }} data-testid={testid}>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {words}
        </Typography>
        {under !== undefined && <Quiet>{under}</Quiet>}
      </Box>
      {children}
    </Box>
  )
}

/** One in-game button and the switches of what is on it. */
function ButtonRow({ layer, on, counts, fine }: { layer: PackLayer; on: ReadonlySet<MarkerKind>; counts: PackCounts | null; fine: boolean }): JSX.Element {
  const kinds = MARKER_KINDS.filter((k) => PACK_STYLES[k].layer === layer && (fine || PACK_STYLES[k].fine !== true))
  return (
    <Labelled words={`Button ${String(layer)}`} under={PACK_LAYER_WORDS[layer]} testid={`maps-pack-button-${String(layer)}`}>
      <FilterChips label={`On button ${String(layer)}`}>
        {kinds.map((k) => (
          <FilterChip
            key={k}
            label={PACK_STYLES[k].name}
            on={on.has(k)}
            onChange={(v) => {
              savePackKind(k, v)
            }}
            count={counts?.[k] ?? null}
            title={PACK_STYLES[k].title}
            testId={`maps-pack-kind-${k}`}
          />
        ))}
      </FilterChips>
    </Labelled>
  )
}

/** The switches: what goes on each in-game button. */
function Choices({ choices, markers, zoneLines }: { choices: PackChoices; markers: PackMarkers | null; zoneLines: number | undefined }): JSX.Element {
  const [fine, setFine] = useState(false)
  const { kinds, symbols } = choices
  const on = useMemo(() => new Set(kinds), [kinds])
  const counts = markers === null || zoneLines === undefined ? null : { ...markers.counts, zoneline: zoneLines }
  const crowded = markers === null ? '' : packCrowded(markers.crowded)
  const changed = MARKER_KINDS.filter((k) => PACK_STYLES[k].fine === true && on.has(k) === (PACK_STYLES[k].off === true)).length
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1.25 }} data-testid="maps-pack-choices">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="subtitle2">What goes on the maps</Typography>
        {!isDefaultChoices(choices) && (
          <Button size="small" color="warning" onClick={resetPackChoices} data-testid="maps-pack-reset">
            Reset to defaults
          </Button>
        )}
      </Stack>
      {PACK_LAYERS.map((layer) => (
        <ButtonRow key={layer} layer={layer} on={on} counts={counts} fine={fine} />
      ))}
      <Labelled words="Look">
        <FilterChips label="Look">
          <FilterChip label="Draw symbols" on={symbols} onChange={savePackSymbols} title="Druid port: ring. Wizard port: star. Succor point: cross. Voidling: diamond." testId="maps-pack-symbols" />
        </FilterChips>
      </Labelled>
      <Box>
        <FoldToggle
          label={fine ? 'Fewer choices' : `More choices: item ports, other mobs, guards, townsfolk${changed > 0 ? ` (${String(changed)} changed)` : ''}`}
          open={fine}
          onToggle={() => {
            setFine(!fine)
          }}
          testId="maps-pack-more"
        />
      </Box>
      <Quiet>The Base button is always the game&apos;s own map, labels included. A number is how many spots the app knows; an NPC of two kinds shows once.</Quiet>
      {crowded !== '' && (
        <Typography variant="body2" sx={{ color: 'warning.main' }} data-testid="maps-pack-crowded">
          {crowded}
        </Typography>
      )}
    </Paper>
  )
}

/** What the maps in game are now, by their own mark file. */
function OnDisk({ status }: { status: PackStatus }): JSX.Element {
  const { state, made, dir, baseBytes } = status
  return (
    <Box data-testid="maps-pack-status" data-state={state}>
      {state === 'none' && <Typography variant="body2">Not made yet. They take about {packSize(baseBytes)} on disk.</Typography>}
      {state === 'foreign' && <Alert severity="warning">{packRefused('foreign-folder')}</Alert>}
      {state === 'locked' && <Alert severity="warning">{packRefused('no-permission')}</Alert>}
      {state === 'no-maps' && <Alert severity="warning">{packRefused('no-maps-folder')}</Alert>}
      {state === 'ours' && made !== undefined && <Typography variant="body2">In game now, made {formatDateTime(made.at, { dateStyle: 'medium', timeStyle: 'short' })}.</Typography>}
      {state === 'ours' && made?.zones !== undefined && made.counts !== undefined && <Quiet testid="maps-pack-summary">{packSummary({ zones: made.zones, counts: made.counts })}{made.bytes !== undefined && ` ${packSize(made.bytes)} on disk.`}</Quiet>}
      <Typography variant="caption" component="div" sx={{ color: 'text.secondary', wordBreak: 'break-all' }} data-testid="maps-pack-dir">
        {dir}
      </Typography>
    </Box>
  )
}

function Fold({ label, testid, first = false, children }: { label: string; testid: string; first?: boolean; children: ReactNode }): JSX.Element {
  const [open, setOpen] = useState(first)
  return (
    <Box>
      <FoldToggle
        label={label}
        open={open}
        onToggle={() => {
          setOpen(!open)
        }}
        testId={testid}
      />
      {open && <Box sx={{ pt: 0.5 }}>{children}</Box>}
    </Box>
  )
}

function InGame({ name }: { name: string }): JSX.Element {
  return (
    <Fold label="How to use them in game" testid="maps-pack-steps" first>
      <Box component="ol" sx={{ m: 0, pl: 2.5, typography: 'body2' }}>
        <li>Open the map (M).</li>
        <li>In the list at the top left of the map window, pick {name}. If it is not there, log out to character select and back in.</li>
        <li>Under Layers, buttons 1, 2 and 3 show and hide the marks.</li>
        <li>If marks look faint or are missing, turn Filter Z off: most of them have no known height.</li>
      </Box>
    </Fold>
  )
}

function Warn({ words, testid }: { words: string; testid: string }): JSX.Element | null {
  return words === '' ? null : (
    <Alert severity="warning" data-testid={testid}>
      {words}
    </Alert>
  )
}

const buttonWords = (busy: boolean, status: PackStatus | null): string => (busy ? 'Generating…' : status?.state === 'ours' ? 'Regenerate maps' : 'Generate maps')
const canWrite = (status: PackStatus | null): boolean => status !== null && ['none', 'ours', 'locked'].includes(status.state)

/** The maps on disk, whether they still are what the switches ask for, and the button. `write` is absent while the marks are worked out. */
function PackPanel({ pack, stale, write }: { pack: Pack; stale: string; write: (() => void) | undefined }): JSX.Element {
  const { status, result, busy } = pack
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1 }}>
      {status !== null && <OnDisk status={status} />}
      {stale !== '' && (
        <Typography variant="body2" sx={{ color: 'warning.main' }} data-testid="maps-pack-stale">
          {stale}
        </Typography>
      )}
      {!busy && <Warn words={packKept(status?.made?.kept ?? [])} testid="maps-pack-kept" />}
      {result !== null && !busy && <Warn words={result.ok ? packTrouble(result) : packRefused(result.reason)} testid="maps-pack-trouble" />}
      <Box>
        <Button size="small" variant="outlined" disabled={busy || !canWrite(status) || write === undefined} onClick={write} data-testid="maps-generate">
          {buttonWords(busy, status)}
        </Button>
      </Box>
    </Paper>
  )
}

function LeftOut({ lines }: { lines: readonly string[] }): JSX.Element | null {
  if (lines.length === 0) return null
  return (
    <Fold label="What is left out" testid="maps-pack-left-out">
      {lines.map((t) => (
        <Typography key={t} variant="body2">
          {t}
        </Typography>
      ))}
    </Fold>
  )
}

/** The marks for the switches, and their stamp. `marks` is null until the data is in, `ready` false while a switch settles. */
function useMarks(kinds: readonly MarkerKind[]): { marks: PackMarkers | null; key: string; ready: boolean } {
  const sources = usePackSources()
  // the chip turns at once; the counts of 8,000 mobs follow
  const settled = useDeferredValue(kinds)
  const marks = useMemo(() => (sources === null ? null : packMarkers(sources, settled)), [sources, settled])
  const key = useMemo(() => (marks === null ? '' : packKey(marks.zones)), [marks])
  return { marks, key, ready: marks !== null && settled === kinds }
}

export default function Cartographer({ onOpenZoneMap }: { onOpenZoneMap: () => void }): JSX.Element {
  const choices = usePackChoices()
  const { marks, key, ready } = useMarks(choices.kinds)
  const pack = usePack()
  const { status, result, busy, run } = pack
  const stale = status !== null && ready && !busy ? packStale(status, choices, key) : ''
  const leftOut = marks === null ? [] : packLeftOut(marks, result?.ok === true && stale === '' ? result : undefined)
  const write = (): void => {
    if (marks !== null) run(marks, choices)
  }
  return (
    <Stack spacing={1.5} sx={{ minHeight: 0, overflowY: 'auto', pr: 0.5 }} data-testid="maps-cartographer">
      <Typography variant="body2">
        Puts the marks of the{' '}
        <Link component="button" variant="body2" onClick={onOpenZoneMap} sx={{ verticalAlign: 'baseline' }} data-testid="maps-pack-zone-link">
          Zone map
        </Link>{' '}
        on the game&apos;s own map window, as a map set you pick there. It has a folder of its own, as Brewall&apos;s maps do: the game&apos;s default maps and
        your other map sets are never changed.
      </Typography>
      <PackPanel pack={pack} stale={stale} write={ready ? write : undefined} />
      <Choices choices={choices} markers={marks} zoneLines={status?.zoneLines} />
      {status !== null && <InGame name={status.name} />}
      <LeftOut lines={leftOut} />
      {status?.state === 'ours' && (
        <Fold label="How to remove them" testid="maps-pack-remove">
          <Typography variant="body2">Pick another map set in game, then delete the {status.name} folder named above.</Typography>
        </Fold>
      )}
    </Stack>
  )
}
