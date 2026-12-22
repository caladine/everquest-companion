// pets/PetIdleSetting.tsx - the Pet Den's one setting for the pet idle alert (competitor plan W7, owner 2026-12-22):
// how many seconds your pet may stand still in your fight before the Alerts tab's "Pet idle in your fight" alert fires.
// On, off, sound and voice are that alert's, on the Alerts tab (shared/petIdle.ts).

import { useState, type JSX } from 'react'
import { Stack, TextField, Typography } from '@mui/material'
import { PET_IDLE_MAX_SEC, PET_IDLE_MIN_SEC } from '@shared/petIdle'
import { Tooltip } from '../../lib/Tooltip'
import { usePetIdleSec } from './usePetIdleSec'

const TIP =
  'Warns when your pet has not swung for this long while you fight. Quiet when the pet is dead, backed off, holding, or you feign death. A banner only: raise its volume on the Alerts tab ("Pet idle in your fight") to hear it, or turn it off there.'

export function PetIdleSetting(): JSX.Element {
  const [sec, setSec] = usePetIdleSec()
  // Stored once the typing is done (blur or Enter), held to the bounds, as the respawn alert's field.
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (): void => {
    if (draft !== null && draft.trim() !== '') setSec(Number(draft))
    setDraft(null)
  }
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }} data-testid="pets-idle-alert">
      <Tooltip title={TIP}>
        <Typography variant="body2">Pet idle alert after</Typography>
      </Tooltip>
      <TextField
        size="small"
        type="number"
        label={`Seconds (${String(PET_IDLE_MIN_SEC)}-${String(PET_IDLE_MAX_SEC)})`}
        value={draft ?? String(sec)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
        sx={{ width: 132 }}
        slotProps={{ htmlInput: { min: PET_IDLE_MIN_SEC, max: PET_IDLE_MAX_SEC, 'data-testid': 'pets-idle-sec' } }}
      />
    </Stack>
  )
}
