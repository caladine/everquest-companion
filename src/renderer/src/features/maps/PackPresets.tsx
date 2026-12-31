// maps/PackPresets.tsx — the Cartographer's five starting points, and Undo for any press that changes the whole mix at once.

import type { JSX } from 'react'
import { Box, Button, ButtonBase, Stack, Typography } from '@mui/material'
import { PACK_STYLES } from '@shared/mapMarkers'
import { MAP_GROUND } from './packPreviewData'
import { ALL_ZONES, START_LEVELS, kindsAt, levelsWithOwn, sameWanted, type PackLevel } from '../../../../shared/packLevels'
import { resetPackChoices, savePackKindsAt, undoPackMix, usePackUndo, type PackMix, type PackUndo } from './packChoices'
import { PACK_PRESETS, presetKinds, presetOf, presetSays, type PresetId } from './packPresetList'
import { NO_NARROW } from './packQuests'
import { levelName } from './packWords'

/** Drawn as a map's own ink would: a folded map, a compass, crossed swords, a house, four marks. */
const ICON: Readonly<Record<PresetId, string>> = {
  standard: 'M5 8l7-3 8 3 7-3v19l-7 3-8-3-7 3zM12 5v19M20 8v19',
  travel: 'M5 16a11 11 0 1 0 22 0a11 11 0 1 0 -22 0M16 7l3 9-3 9-3-9z',
  hunting: 'M7 6l15 16M25 6L10 22M6 21l5 5M26 21l-5 5',
  town: 'M5 15L16 6l11 9M8 13v13h16V13M13 26v-7h6v7',
  all: 'M5.500 9a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0 -7 0M23 4.500l4.500 4.500-4.500 4.500L18.500 9zM9 19v8M5 23h8M23 19l4 7h-8z'
}

const Icon = ({ id }: { id: PresetId }): JSX.Element => (
  <svg width={28} height={28} viewBox="0 0 32 32" aria-hidden fill="none" stroke="#4a2f08" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" style={{ background: MAP_GROUND.light, borderRadius: 4, flexShrink: 0 }}>
    <path d={ICON[id]} />
  </svg>
)

/** Undo, saying where when that is not where the player is looking. */
function undoWords({ level }: PackUndo, at: PackLevel): string {
  if (level === null) return 'Undo: bring back own choices'
  return level === at ? 'Undo' : `Undo in ${levelName(level)}`
}

/** What the level's switches are now: a starting point, one kind alone, or a mix; and that all zones leave the others theirs. */
function mixWords(choices: PackMix, level: PackLevel, says: string | undefined): string {
  const kinds = kindsAt(choices, level)
  const mix = says ?? (kinds.length === 1 ? `Only this is on: ${PACK_STYLES[kinds[0]].name}.` : 'Your own mix.')
  if (level !== ALL_ZONES || levelsWithOwn(choices.levels).length === 0) return mix
  if (!sameWanted(choices, { kinds: choices.kinds, levels: START_LEVELS })) return `${mix} Places with their own choices keep them.`
  return choices.kinds.includes('merchant') ? `${mix} Merchants are off in Towns.` : mix
}

/** They act on the level whose switches are on the page. */
export function PackPresets({ choices, level }: { choices: PackMix; level: PackLevel }): JSX.Element {
  const undo = usePackUndo()
  // the class limits are for all zones, so they do not make one zone's mix its own
  const now = presetOf({ kinds: kindsAt(choices, level), narrow: level === ALL_ZONES ? choices.narrow : NO_NARROW }, level)
  return (
    <Box data-testid="maps-pack-presets">
      <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
        Start from
      </Typography>
      <Box sx={{ display: 'grid', gap: 0.75, gridTemplateColumns: 'repeat(auto-fill, minmax(124px, 1fr))' }}>
        {PACK_PRESETS.map((p) => (
          <ButtonBase
            key={p.id}
            aria-pressed={now === p}
            title={presetSays(p, level)}
            data-testid={`maps-pack-preset-${p.id}`}
            onClick={() => (p.id === 'standard' && level === ALL_ZONES ? resetPackChoices() : savePackKindsAt(level, presetKinds(p, level), NO_NARROW))}
            sx={{ minHeight: 38, px: 0.625, gap: 1, justifyContent: 'flex-start', borderRadius: 1, border: 1, typography: 'body2', fontWeight: 600, borderColor: now === p ? 'primary.main' : 'divider', color: now === p ? 'primary.main' : 'text.primary', bgcolor: 'background.paper', '&:hover': { borderColor: 'primary.main' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main' } }}
          >
            <Icon id={p.id} />
            {p.name}
          </ButtonBase>
        ))}
      </Box>
      <Stack direction="row" spacing={1} sx={{ mt: 0.5, alignItems: 'center', minHeight: 30 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', flex: 1 }} data-testid="maps-pack-mix">
          {mixWords(choices, level, now && presetSays(now, level))}
        </Typography>
        {undo !== null && (
          <Button size="small" variant="outlined" onClick={undoPackMix} data-testid="maps-pack-undo">
            {undoWords(undo, level)}
          </Button>
        )}
      </Stack>
    </Box>
  )
}
