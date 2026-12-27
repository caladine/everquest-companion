// maps/PackPickPanel.tsx — "Your picks" on the Cartographer: single mobs, NPCs and quests on the in-game maps (owner, 2026-12-27:
// "manually adding only targeted mobs or quests"), found by name, or taken whole from the lists the player already keeps:
// the Zone map's tracked mobs, and the Quests tab's favorites and plan. They are drawn whatever else is off.

import { useMemo, useState, type HTMLAttributes, type JSX, type Key } from 'react'
import { Autocomplete, Box, Button, IconButton, Link, Paper, Stack, TextField, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { ALL_ZONES, isOnAt } from '../../../../shared/packLevels'
import { FilterChip, FilterChips } from '../../components/FilterChip'
import { searchMobs } from '../mobs/mobSearch'
import { savePackKind, savePackList, savePackPicks, usePackLists, type PackList } from './packChoices'
import { KindRow, type PackKindsProps } from './PackKinds'
import { MAX_PICKS, missingWords, pickId, placesWords, searchQuests, withPicks, type PackPick, type PickPlaces } from './packPicks'
import { levelName } from './packWords'
import type { PackData } from './usePackData'

type OptionProps = HTMLAttributes<HTMLLIElement> & { key: Key }

interface Found {
  pick: PackPick
  /** zones and places, to tell two of a name apart */
  note: string
}

const LIMIT = 25

/** What the search box offers for the words typed: NPCs and mobs, then quests. */
function useFound(text: string, { data, placesOf }: PackData): Found[] {
  return useMemo(() => {
    if (text.trim().length < 2) return []
    const npcs = searchMobs(text, LIMIT).map(({ entry }): PackPick => ({ type: 'npc', page: entry.page, name: entry.name }))
    const quests = searchQuests(text, data.quests, LIMIT).map((q): PackPick => ({ type: 'quest', page: q.page, name: q.name }))
    return [...npcs, ...quests].map((pick) => {
      const places = placesOf(pick)
      return { pick, note: places === null ? '' : placesWords(places) }
    })
  }, [text, data, placesOf])
}

function PickSearch({ data, picks, onAdd }: { data: PackData; picks: readonly PackPick[]; onAdd: (p: PackPick) => void }): JSX.Element {
  const [text, setText] = useState('')
  const found = useFound(text, data)
  const full = picks.length >= MAX_PICKS
  return (
    <Autocomplete<Found>
      size="small"
      fullWidth
      disabled={full}
      options={found}
      value={null}
      inputValue={text}
      onInputChange={(_e, v, why) => {
        if (why !== 'selectOption') setText(v)
      }}
      onChange={(_e, f) => {
        if (f === null) return
        onAdd(f.pick)
        setText('')
      }}
      filterOptions={(o) => o}
      groupBy={(f) => (f.pick.type === 'npc' ? 'Mobs and NPCs' : 'Quests')}
      getOptionLabel={(f) => f.pick.name}
      getOptionKey={(f) => pickId(f.pick)}
      getOptionDisabled={(f) => picks.some((p) => pickId(p) === pickId(f.pick))}
      noOptionsText={text.trim().length < 2 ? 'Type two letters or more.' : 'Nothing by that name.'}
      renderOption={(props: OptionProps, f) => {
        const { key, ...rest } = props
        return (
          <li key={key} {...rest} data-testid="maps-pack-pick-option" data-pick={pickId(f.pick)}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2">{f.pick.name}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {f.note}
              </Typography>
            </Box>
          </li>
        )
      }}
      renderInput={(params) => (
        <TextField {...params} placeholder={full ? `The list is full (${String(MAX_PICKS)})` : 'Add a mob, NPC or quest by name'} slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'aria-label': 'Add a mob, NPC or quest by name', 'data-testid': 'maps-pack-pick-search' } }} />
      )}
    />
  )
}

const LIST_CHIPS: readonly { list: PackList; label: string; title: string; empty: string }[] = [
  { list: 'tracked', label: 'Tracked mobs', title: 'The mobs you track on the Zone map, and those you watch on the Timers tab', empty: 'Track a mob on the Zone map, or watch one on the Timers tab, first' },
  { list: 'favorites', label: 'Favorite quests', title: 'The NPCs of the quests with a star on the Quests tab', empty: 'Star a quest on the Quests tab first' },
  { list: 'plan', label: 'Quest plan', title: 'The NPCs of the quests in your plan on the Quests tab', empty: 'Add a quest to your plan on the Quests tab first' }
]

function OwnLists({ lists }: { lists: PackData['lists'] }): JSX.Element {
  const on = usePackLists()
  return (
    <Box>
      <Typography variant="caption" component="div" sx={{ color: 'text.secondary', mb: 0.5 }}>
        Or add a list you already keep. The next Generate puts it in game as it is then. The quest lists are this character&apos;s.
      </Typography>
      <FilterChips label="Your lists">
        {LIST_CHIPS.map(({ list, label, title, empty }) => (
          <FilterChip
            key={list}
            label={label}
            count={lists[list].length}
            on={on.includes(list)}
            disabled={lists[list].length === 0 && !on.includes(list)}
            title={lists[list].length === 0 ? empty : title}
            onChange={(v) => {
              savePackList(list, v)
              if (v) savePackKind('pick', true)
            }}
            testId={`maps-pack-list-${list}`}
          />
        ))}
      </FilterChips>
    </Box>
  )
}

function PickRow({ at, onRemove, onZone }: { at: PickPlaces; onRemove: () => void; onZone: (zone: string) => void }): JSX.Element {
  const { pick, zones } = at
  const missing = pick.type === 'npc' && at.spots > 0 ? '' : missingWords(at.missing)
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start', py: 0.5, borderTop: 1, borderColor: 'divider' }} data-testid="maps-pack-pick" data-pick={pickId(pick)} data-spots={at.spots}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
          {zones.length === 0 ? (
            pick.name
          ) : (
            <Link component="button" variant="body2" onClick={() => onZone(zones[0].zone)} title={`Shows ${zones[0].name} in the preview`} sx={{ fontWeight: 600, textAlign: 'left' }}>
              {pick.name}
            </Link>
          )}
          {pick.type === 'quest' && ' (quest)'}
        </Typography>
        <Typography variant="caption" component="div" sx={{ color: at.spots === 0 ? 'warning.main' : 'text.secondary', lineHeight: 1.35 }}>
          {placesWords(at)}
        </Typography>
        {missing !== '' && (
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary', lineHeight: 1.35 }}>
            {missing}
          </Typography>
        )}
      </Box>
      <IconButton size="small" aria-label={`Remove ${pick.name}`} onClick={onRemove} data-testid="maps-pack-pick-remove">
        <CloseIcon fontSize="small" />
      </IconButton>
    </Stack>
  )
}

export function PackPickPanel({ data, rows, onZone }: { data: PackData; rows: PackKindsProps; onZone: (zone: string) => void }): JSX.Element {
  const { places, lists } = data
  const [removed, setRemoved] = useState<readonly PackPick[] | null>(null)
  const picks = places.map((p) => p.pick)
  const { level } = rows
  const off = !isOnAt(data.choices, level, 'pick')
  const add = (p: PackPick): void => {
    setRemoved(null)
    savePackPicks(withPicks(picks, [p]))
    savePackKind('pick', true)
  }
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1 }} data-testid="maps-pack-picks">
      <KindRow kind="pick" {...rows} />
      <PickSearch data={data} picks={picks} onAdd={add} />
      {places.length > 0 && (
        <Box sx={{ maxHeight: 260, overflowY: 'auto', pr: 0.5 }}>
          {places.map((at) => (
            <PickRow key={pickId(at.pick)} at={at} onZone={onZone} onRemove={() => savePackPicks(picks.filter((p) => pickId(p) !== pickId(at.pick)))} />
          ))}
        </Box>
      )}
      <Stack direction="row" spacing={1}>
        {places.length > 1 && (
          <Button
            size="small"
            color="error"
            onClick={() => {
              setRemoved(picks)
              savePackPicks([])
            }}
            data-testid="maps-pack-picks-clear"
          >
            Remove all {places.length}
          </Button>
        )}
        {removed !== null && places.length === 0 && (
          <Button
            size="small"
            variant="outlined"
            onClick={() => {
              savePackPicks(removed)
              setRemoved(null)
            }}
            data-testid="maps-pack-picks-undo"
          >
            Undo: bring back {removed.length}
          </Button>
        )}
      </Stack>
      <OwnLists lists={lists} />
      {off && places.length > 0 && (
        <Typography variant="caption" sx={{ color: 'warning.main' }}>
          {level === ALL_ZONES ? 'Your picks are switched off, so they are not on the maps.' : `Your picks are switched off for ${levelName(level)}.`}
        </Typography>
      )}
    </Paper>
  )
}
