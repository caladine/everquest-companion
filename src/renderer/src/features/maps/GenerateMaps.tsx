// maps/GenerateMaps.tsx — "Generate maps" on the Maps tab's top row (owner, 2026-12-27: "someone could click on the map tab
// at the top 'generate maps' and that way in game they could select a map that has all our stuff"). Asks once, writes the
// pack into the game's maps folder (main/maps/communityPack.ts), then says what was written, where, and how to pick it.

import { useState, type JSX } from 'react'
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import type { PackResult } from '@shared/mapMarkers'
import { Confirm, Line } from '../macros/GameFileSend'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { useMapsEra } from './useMapData'
import { useVoidlingSpots } from './useVoidlings'
import { packMarkers, type PackMarkers } from './packMarkers'
import { packLeftOut, packRefused, packSummary, packTrouble } from './packWords'

interface Outcome {
  result: PackResult
  markers: Pick<PackMarkers, 'noSpot' | 'townsfolk'>
}

const NOTHING: Outcome['markers'] = { noSpot: { voidlings: 0, ports: 0, mobs: 0 }, townsfolk: 0 }

function Steps({ name }: { name: string }): JSX.Element {
  return (
    <Box component="ol" sx={{ m: 0, pl: 2.5, typography: 'body2' }}>
      <li>Open the map in game (M).</li>
      <li>In the list at the top left of the map window, pick {name}. If it is not there, log out to character select and back in.</li>
      <li>Buttons 1, 2 and 3 under Layers switch the marks: 1 is getting around, 2 is named mobs, 3 is quest NPCs, merchants, bankers and guildmasters.</li>
      <li>If marks look faint or are missing, turn Filter Z off: most of them have no known height.</li>
    </Box>
  )
}

function ResultDialog({ outcome, onClose }: { outcome: Outcome; onClose: () => void }): JSX.Element {
  const { result, markers } = outcome
  const trouble = result.ok ? packTrouble(result) : ''
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" data-testid="maps-pack-result">
      <DialogTitle>{result.ok ? 'Maps generated' : 'No maps generated'}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          {result.ok ? (
            <>
              <Line>{packSummary(result)}</Line>
              {trouble !== '' && <Alert severity="warning">{trouble}</Alert>}
              <Steps name={result.name} />
              {packLeftOut(result, markers).map((t) => (
                <Typography key={t} variant="caption" sx={{ color: 'text.secondary' }}>
                  {t}
                </Typography>
              ))}
            </>
          ) : (
            <Alert severity="warning">{packRefused(result.reason)}</Alert>
          )}
          {result.dir !== undefined && (
            <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-all' }} data-testid="maps-pack-dir">
              {result.dir}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

export function GenerateMaps(): JSX.Element {
  const voidlings = useVoidlingSpots()
  const era = useMapsEra()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const run = async (): Promise<void> => {
    setBusy(true)
    try {
      const [ports, { default: quests }] = await Promise.all([window.eq.getZonePorts(), import('../../data/eqlegends/quests.json')])
      const givers = new Set((quests as { quests: { giver?: string }[] }).quests.flatMap((q) => q.giver ?? []))
      const markers = packMarkers({ catalog: MOB_CATALOG, voidlings, ports, givers, era })
      setOutcome({ result: await window.eq.generateMapPack(markers.zones), markers })
    } catch {
      setOutcome({ result: { ok: false, reason: 'bad-request' }, markers: NOTHING })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button size="small" variant="outlined" disabled={busy} onClick={() => setAsking(true)} data-testid="maps-generate" sx={{ flexShrink: 0 }}>
        {busy ? 'Generating…' : 'Generate maps'}
      </Button>
      <Confirm open={asking} title="Generate maps for the game?" action="Generate" testid="maps-generate" onClose={() => setAsking(false)} onConfirm={() => void run()}>
        <Line>Adds a map set, Community-Edition, to the map window in game: the game&apos;s own maps with succor points, port landings, voidlings, named mobs, quest NPCs and merchants on them.</Line>
        <Line>It gets a folder of its own. Your other maps are not touched.</Line>
      </Confirm>
      {outcome !== null && <ResultDialog outcome={outcome} onClose={() => setOutcome(null)} />}
    </>
  )
}
