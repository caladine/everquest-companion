// maps/PackStatusPanel.tsx — the pack on disk, on the Cartographer: what is in game now, whether it is still what the choices ask
// for, the button that writes it, and how to use and remove it.

import { useState, type JSX, type ReactNode } from 'react'
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material'
import type { MapLook } from '@shared/mapInk'
import type { PackStatus } from '@shared/mapMarkers'
import { ViewToggle } from '../../components/ViewToggle'
import { FoldToggle } from '../../lib/FoldToggle'
import { formatDateTime } from '../../lib/formatDate'
import { savePackLook } from './packChoices'
import { packKept, packRefused, packSize, packSummary, packTrouble } from './packWords'
import type { Pack } from './usePackData'

export const canWrite = (status: PackStatus | null): boolean => status !== null && ['none', 'ours', 'locked'].includes(status.state)

export function PackFold({ label, testid, first = false, children }: { label: string; testid: string; first?: boolean; children: ReactNode }): JSX.Element {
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

function Warn({ words, testid }: { words: string; testid: string }): JSX.Element | null {
  return words === '' ? null : (
    <Alert severity="warning" data-testid={testid}>
      {words}
    </Alert>
  )
}

/** What the maps in game are now, by their own mark file. */
function OnDisk({ status }: { status: PackStatus }): JSX.Element {
  const { state, made, baseBytes } = status
  return (
    <>
      {state === 'none' && <Typography variant="body2">Not in the game yet. The maps take about {packSize(baseBytes)} on disk.</Typography>}
      {state === 'foreign' && <Alert severity="warning">{packRefused('foreign-folder')}</Alert>}
      {state === 'locked' && <Alert severity="warning">{packRefused('no-permission')}</Alert>}
      {state === 'no-maps' && <Alert severity="warning">{packRefused('no-maps-folder')}</Alert>}
      {state === 'ours' && made !== undefined && <Typography variant="body2">In game now, made {formatDateTime(made.at, { dateStyle: 'medium', timeStyle: 'short' })}.</Typography>}
    </>
  )
}

function Contents({ status }: { status: PackStatus }): JSX.Element {
  const { made, dir } = status
  return (
    <Box sx={{ typography: 'caption', color: 'text.secondary' }}>
      {made?.zones !== undefined && made.counts !== undefined && (
        <Box data-testid="maps-pack-summary">
          {packSummary({ zones: made.zones, counts: made.counts })}
          {made.bytes !== undefined && ` ${packSize(made.bytes)} on disk.`}
        </Box>
      )}
      <Box data-testid="maps-pack-dir" sx={{ wordBreak: 'break-all' }}>
        {dir}
      </Box>
    </Box>
  )
}

/** Solid when there is something to write: nothing in game yet, or not what the choices ask for. */
export function GenerateButton({ pack, stale, write, testid }: { pack: Pack; stale: string; write: (() => void) | undefined; testid: string }): JSX.Element {
  const { status, busy } = pack
  const ours = status?.state === 'ours'
  return (
    <Button size="small" variant={stale !== '' || !ours ? 'contained' : 'outlined'} disabled={busy || !canWrite(status) || write === undefined} onClick={write} data-testid={testid} sx={{ flexShrink: 0 }}>
      {busy ? 'Generating…' : ours ? 'Regenerate maps' : 'Generate maps'}
    </Button>
  )
}

/** Which set the page is about: the one for the game's light map window, or the dark one. Each is a folder of its own. */
function LookPick({ look }: { look: MapLook }): JSX.Element {
  return (
    <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography variant="body2">Map background in game</Typography>
      <ViewToggle
        label="Map background in game"
        value={look}
        onChange={savePackLook}
        testId="maps-pack-look"
        options={[
          { value: 'light', label: 'Light', title: "The game's own map colors", testId: 'maps-pack-look-light' },
          { value: 'dark', label: 'Dark', title: 'Lighter walls, names and marks, as a map set of their own', testId: 'maps-pack-look-dark' }
        ]}
      />
    </Stack>
  )
}

function OtherSet({ words }: { words: string }): JSX.Element | null {
  return words === '' ? null : (
    <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="maps-pack-other">
      {words}
    </Typography>
  )
}

export interface PackStatusPanelProps {
  pack: Pack
  look: MapLook
  stale: string
  /** what there is to say of the other look's set (`packOther`) */
  other: string
  /** absent while the marks are worked out */
  write: (() => void) | undefined
}

export function PackStatusPanel({ pack, look, stale, other, write }: PackStatusPanelProps): JSX.Element {
  const { status, result, busy } = pack
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1 }} data-testid="maps-pack-status" data-state={status?.state}>
      <LookPick look={look} />
      <Stack direction="row" useFlexGap spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
          {status !== null && <OnDisk status={status} />}
          {stale !== '' && (
            <Typography variant="body2" sx={{ color: 'warning.main' }} data-testid="maps-pack-stale">
              {stale}
            </Typography>
          )}
          <OtherSet words={other} />
        </Box>
        <GenerateButton pack={pack} stale={stale} write={write} testid="maps-generate" />
      </Stack>
      {!busy && <Warn words={packKept(status?.made?.kept ?? [])} testid="maps-pack-kept" />}
      {result !== null && !busy && <Warn words={result.ok ? packTrouble(result) : packRefused(result.reason)} testid="maps-pack-trouble" />}
      {status !== null && (
        <PackFold label={status.state === 'ours' ? 'What is in them, and where' : 'Where they go'} testid="maps-pack-contents">
          <Contents status={status} />
        </PackFold>
      )}
    </Paper>
  )
}

export function PackHelp({ status, leftOut }: { status: PackStatus | null; leftOut: readonly string[] }): JSX.Element {
  return (
    <>
      {status !== null && (
        <PackFold label="How to use them in game" testid="maps-pack-steps" first>
          <Box component="ol" sx={{ m: 0, pl: 2.5, typography: 'body2' }}>
            <li>Open the map (M).</li>
            <li>In the list at the top left of the map window, pick {status.name}. If it is not there, log out to character select and back in.</li>
            <li>Under Layers, buttons 1, 2 and 3 show and hide the marks.</li>
            <li>If marks look faint or are missing, turn Filter Z off: most of them have no known height.</li>
          </Box>
        </PackFold>
      )}
      {leftOut.length > 0 && (
        <PackFold label="What is left out" testid="maps-pack-left-out">
          {leftOut.map((t) => (
            <Typography key={t} variant="body2">
              {t}
            </Typography>
          ))}
        </PackFold>
      )}
      {status?.state === 'ours' && (
        <PackFold label="How to remove them" testid="maps-pack-remove">
          <Typography variant="body2">Pick another map set in game, then delete the {status.name} folder in the game&apos;s maps folder.</Typography>
        </PackFold>
      )}
    </>
  )
}
