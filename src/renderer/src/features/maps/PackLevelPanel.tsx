// maps/PackLevelPanel.tsx — "Applies to": the Cartographer's one choice of whose switches are on the page, all zones, Towns or the zone
// in the preview (shared/packLevels.ts; owner, 2026-12-27: "Maybe there are defaults they can chose for all zones, ND they cn override
// settings per zone?"). Under it, only once there are any, the places with choices of their own: each a press away, and cleared by its x.

import { useState, type JSX } from 'react'
import { Box, Button, IconButton, Link, Paper, Stack, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { MARKER_KINDS, PACK_STYLES } from '@shared/mapMarkers'
import { ALL_ZONES, TOWNS, TOWN_ZONES, isTown, levelAbove, levelsWithOwn, ownChoices, type PackLevel } from '../../../../shared/packLevels'
import { ViewToggle } from '../../components/ViewToggle'
import { FoldToggle } from '../../lib/FoldToggle'
import { clearPackLevel, clearPackLevels, type PackMix } from './packChoices'
import { levelName, placesList } from './packWords'
import { zoneLabel } from './zoneOptions'

/** Whose switches these are: the zone is always the one in the preview. */
export type LevelPick = 'all' | 'towns' | 'zone'

export interface PackLevelPanelProps {
  choices: PackMix
  at: LevelPick
  onAt: (at: LevelPick) => void
  /** the zone in the preview */
  zone: string | null
  /** show a zone in the preview */
  onZone: (zone: string) => void
  /** the town to show for "Towns"; null while none is known */
  town: string | null
}

const TOWN_NAMES = [...TOWN_ZONES].map(zoneLabel).sort((a, b) => a.localeCompare(b)).join(', ')

const ownNote = (choices: PackMix, level: PackLevel): string | undefined => {
  const n = Object.keys(ownChoices(choices, level)).length
  return n === 0 ? undefined : `${String(n)} own`
}

/** "Off: Merchants. On: Guards, Townsfolk." */
function saysOf(choices: PackMix, level: PackLevel): string {
  const own = ownChoices(choices, level)
  const names = (on: boolean): string => MARKER_KINDS.filter((k) => own[k] === on).map((k) => PACK_STYLES[k].name).join(', ')
  return [names(false) === '' ? '' : `Off: ${names(false)}.`, names(true) === '' ? '' : `On: ${names(true)}.`].filter((t) => t !== '').join(' ')
}

/** One place with choices of its own. */
function OwnRow({ choices, level, onOpen }: { choices: PackMix; level: PackLevel; onOpen: () => void }): JSX.Element {
  const name = levelName(level)
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start', py: 0.5, borderTop: 1, borderColor: 'divider' }} data-testid="maps-pack-own" data-level={level}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Link component="button" variant="body2" onClick={onOpen} title={`Shows ${name} in the preview, with its switches`} sx={{ fontWeight: 600, textAlign: 'left' }}>
          {name}
        </Link>
        <Typography variant="caption" component="div" sx={{ color: 'text.secondary', lineHeight: 1.35 }}>
          {saysOf(choices, level)}
        </Typography>
      </Box>
      <IconButton size="small" aria-label={`Clear the own choices of ${name}`} onClick={() => clearPackLevel(level)} data-testid="maps-pack-own-clear">
        <CloseIcon fontSize="small" />
      </IconButton>
    </Stack>
  )
}

function OwnList({ choices, onAt, onZone, zone, town }: PackLevelPanelProps): JSX.Element | null {
  const [open, setOpen] = useState(false)
  const places = levelsWithOwn(choices.levels)
  if (places.length === 0) return null
  const show = (level: PackLevel): void => {
    if (level !== TOWNS) {
      onAt('zone')
      onZone(level)
      return
    }
    onAt('towns')
    if (town !== null && (zone === null || !isTown(zone))) onZone(town)
  }
  return (
    <Box>
      <FoldToggle label={`Own choices: ${placesList(places)}`} open={open} onToggle={() => setOpen(!open)} testId="maps-pack-own-list" />
      {open && (
        <Box sx={{ maxHeight: 220, overflowY: 'auto', pr: 0.5 }}>
          {places.map((level) => (
            <OwnRow key={level} choices={choices} level={level} onOpen={() => show(level)} />
          ))}
          {places.length > 1 && (
            <Button size="small" color="warning" onClick={clearPackLevels} data-testid="maps-pack-own-clear-all">
              Clear all {places.length}
            </Button>
          )}
        </Box>
      )}
    </Box>
  )
}

function levelWords(level: PackLevel): string {
  if (level === ALL_ZONES) return 'The switches below are for every zone, unless Towns or one zone has its own choice.'
  return level === TOWNS ? `The switches below are for the ${String(TOWN_ZONES.size)} towns only.` : `The switches below are for ${levelName(level)} only.`
}

/** What the picked level covers, in a line, and the way back to the level above. */
function LevelLine({ choices, at, zone, onZone, town }: PackLevelPanelProps): JSX.Element {
  const level = at === 'zone' ? (zone ?? ALL_ZONES) : at
  const above = levelAbove(level)
  const elsewhere = level === TOWNS && town !== null && (zone === null || !isTown(zone))
  return (
    <Stack direction="row" useFlexGap spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography variant="caption" sx={{ color: 'text.secondary', flex: '1 1 180px' }} data-testid="maps-pack-level-words">
        {levelWords(level)}
        {elsewhere && (
          <>
            {' '}
            The preview is not a town.{' '}
            <Link component="button" variant="caption" onClick={() => onZone(town)} sx={{ verticalAlign: 'baseline' }} data-testid="maps-pack-show-town">
              Show {zoneLabel(town)}
            </Link>
          </>
        )}
      </Typography>
      {above !== null && Object.keys(ownChoices(choices, level)).length > 0 && (
        <Button size="small" color="warning" onClick={() => clearPackLevel(level)} data-testid="maps-pack-level-clear" sx={{ py: 0 }}>
          Same as {levelName(above)}
        </Button>
      )}
    </Stack>
  )
}

export function PackLevelPanel(p: PackLevelPanelProps): JSX.Element {
  const { choices, at, onAt, zone } = p
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1, display: 'grid', gap: 0.75, borderColor: at === 'all' ? 'divider' : 'primary.main' }} data-testid="maps-pack-levels">
      <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2">Applies to</Typography>
        <ViewToggle<LevelPick>
          label="Applies to"
          value={at}
          onChange={onAt}
          testId="maps-pack-level"
          options={[
            { value: 'all', label: levelName(ALL_ZONES), testId: 'maps-pack-level-all' },
            { value: 'towns', label: levelName(TOWNS), note: ownNote(choices, TOWNS), title: TOWN_NAMES, testId: 'maps-pack-level-towns' },
            ...(zone === null ? [] : [{ value: 'zone' as const, label: zoneLabel(zone), note: ownNote(choices, zone), title: 'Only the zone in the preview', testId: 'maps-pack-level-zone' }])
          ]}
        />
      </Stack>
      <LevelLine {...p} />
      <OwnList {...p} />
    </Paper>
  )
}
