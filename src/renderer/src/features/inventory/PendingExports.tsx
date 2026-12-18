// inventory/PendingExports.tsx — each inventory export not filed yet, as a card (fork #43, owner 2026-12-18 "option
// D"): "Export of <time>: file under [loadout] / New loadout…", File and Dismiss, the pre-selected guess and why
// (shared/loadoutGear.ts `guessLoadout`), and the warning that the app cannot see loadout swaps. Nothing is filed
// without the File click. The newest card shows; older ones behind "Show N older".

import { useMemo, useState, type JSX } from 'react'
import { Box, Button, Link, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { guessLoadout, loadoutsByName, type LoadoutGearState, type PendingExport } from '@shared/loadoutGear'
import { asOf, guessWords, loadoutTitle, PENDING_WARNING, whoWords } from './loadoutWords'
import type { LoadoutGearView } from './useLoadoutGear'

const NEW = '__new__'

function PendingCard({ p, gear, now }: { p: PendingExport; gear: LoadoutGearView; now: number }): JSX.Element {
  const state: LoadoutGearState = gear.state
  const guess = useMemo(() => guessLoadout(state, p), [state, p])
  const [pick, setPick] = useState(guess.kind === 'new' ? NEW : guess.id)
  const [name, setName] = useState(guess.kind === 'new' ? guess.name : '')
  const list = useMemo(() => loadoutsByName(state), [state])
  const newer = (id: string): boolean => {
    const snap = state.loadouts.find((l) => l.id === id)?.snapshot
    return snap !== null && snap !== undefined && snap.at >= p.at
  }
  // a picked loadout forgotten meanwhile falls back to a new one
  const value = pick === NEW || list.some((l) => l.id === pick) ? pick : NEW
  const ok = value === NEW ? name.trim() !== '' : !newer(value)
  const file = (): void => gear.file(p.at, value === NEW ? { name } : { id: value })
  return (
    <Paper variant="outlined" sx={{ p: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }} data-testid="inventory-pending">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {`${asOf(p.at, now).replace(/^export/, 'Export')}: file under`}
        </Typography>
        <TextField select size="small" value={value} onChange={(e) => setPick(e.target.value)} sx={{ minWidth: 220 }} slotProps={{ htmlInput: { 'data-testid': 'inventory-pending-pick' } }}>
          {list.map((l) => (
            <MenuItem key={l.id} value={l.id} disabled={newer(l.id)} data-testid="inventory-pending-option">
              {newer(l.id) ? `${loadoutTitle(l)}: has a newer export` : loadoutTitle(l)}
            </MenuItem>
          ))}
          <MenuItem value={NEW} data-testid="inventory-pending-option">
            New loadout…
          </MenuItem>
        </TextField>
        {value === NEW && (
          <TextField size="small" label="Name" value={name} onChange={(e) => setName(e.target.value)} sx={{ width: 180 }} slotProps={{ htmlInput: { maxLength: 40, 'data-testid': 'inventory-pending-name' } }} />
        )}
        <Button size="small" variant="contained" disabled={!ok} onClick={file} data-testid="inventory-pending-file">
          File
        </Button>
        <Button size="small" onClick={() => gear.forget({ pending: p.at })} data-testid="inventory-pending-dismiss">
          Dismiss
        </Button>
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="inventory-pending-why">
        {`${whoWords(p)} ${guessWords(guess, state)}`}
      </Typography>
      <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="inventory-pending-warning">
        {PENDING_WARNING}
      </Typography>
    </Paper>
  )
}

/** The pending exports, newest first; the older ones fold behind a link. */
export function PendingExports({ gear }: { gear: LoadoutGearView }): JSX.Element | null {
  const [all, setAll] = useState(false)
  const pending = gear.state.pending
  if (pending.length === 0) return null
  const now = Date.now()
  const shown = all ? pending : pending.slice(0, 1)
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }} data-testid="inventory-pending-list">
      {shown.map((p) => (
        <PendingCard key={p.at} p={p} gear={gear} now={now} />
      ))}
      {pending.length > 1 && (
        <Link component="button" variant="caption" underline="hover" onClick={() => setAll(!all)} sx={{ alignSelf: 'flex-start' }} data-testid="inventory-pending-more">
          {all ? 'Show only the newest export' : `Show ${String(pending.length - 1)} older export${pending.length === 2 ? '' : 's'} not filed`}
        </Link>
      )}
    </Box>
  )
}
