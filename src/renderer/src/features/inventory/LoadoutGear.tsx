// inventory/LoadoutGear.tsx — what each class loadout has equipped, on the Inventory tab (fork #43; the rules are
// shared/loadoutGear.ts, the words loadoutWords.ts, the data useLoadoutGear.ts). The "Loadouts (n)" chip and its list
// (each loadout the player named, its classes, its last export's age and any stale warning, Rename and Forget, Add);
// the Equipped in column; the note beside the tags. The pending exports are PendingExports.tsx.

import { useMemo, useState, type JSX } from 'react'
import { Button, Chip, Popover, Stack, TableCell, TextField, Typography } from '@mui/material'
import { loadoutsByName, type Loadout, type LoadoutGearState } from '@shared/loadoutGear'
import type { CarryColumn } from './CarryTable'
import { cellText, HELD_COLUMN_LABEL, type HeldCol, type JudgedItem } from './heldItems'
import { asOf, HOW_TO_FILE, loadoutsHover, loadoutTitle, NO_SNAPSHOT, staleWords, TAGS_NOTE } from './loadoutWords'
import type { LoadoutGearView } from './useLoadoutGear'

/** The Equipped in column: the names of the loadouts wearing it; the hover has their slots, ages, warnings and the note. */
export function loadoutsColumn(state: LoadoutGearState, now: number): CarryColumn<JudgedItem, HeldCol> {
  return {
    id: 'loadouts',
    label: HELD_COLUMN_LABEL.loadouts,
    title: 'The loadouts that had it equipped in the last export you filed under each. Loadouts (the chip above) lists them.',
    kind: 'text',
    sortable: true,
    size: 13,
    max: 260,
    cover: 0.9,
    cell: (it) => cellText(it, 'loadouts'),
    draw: (it) => (
      <TableCell data-testid="inventory-loadouts" title={loadoutsHover(it.loadouts ?? [], state, now)} sx={{ fontSize: 13, color: 'text.secondary' }}>
        {cellText(it, 'loadouts')}
      </TableCell>
    )
  }
}

/** The one line beside the tags (owner: warnings, and the app touches nothing). */
export function LoadoutsNote(): JSX.Element {
  return (
    <Typography variant="caption" data-testid="inventory-loadouts-note" sx={{ color: 'text.secondary', flexShrink: 0 }}>
      {TAGS_NOTE}
    </Typography>
  )
}

/** A name field with its button; Enter does the same. */
function NameField({ initial, label, action, onDone, testId }: { initial: string; label: string; action: string; onDone: (name: string) => void; testId: string }): JSX.Element {
  const [name, setName] = useState(initial)
  const ok = name.trim() !== ''
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
      <TextField
        size="small"
        label={label}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && ok) onDone(name)
        }}
        slotProps={{ htmlInput: { maxLength: 40, 'data-testid': `${testId}-name` } }}
        sx={{ flex: 1 }}
      />
      <Button size="small" disabled={!ok} onClick={() => onDone(name)} data-testid={`${testId}-ok`}>
        {action}
      </Button>
    </Stack>
  )
}

/** One loadout in the list: its name and classes, its export's age or that it has none, a stale warning, Rename, Forget. */
function LoadoutRow({ l, gear, now }: { l: Loadout; gear: LoadoutGearView; now: number }): JSX.Element {
  const [renaming, setRenaming] = useState(false)
  const stale = staleWords(gear.state, l, now)
  return (
    <Stack spacing={0.25} data-testid="inventory-loadouts-row">
      {renaming ? (
        <NameField
          initial={l.name}
          label="Name"
          action="Save"
          testId="inventory-loadouts-rename"
          onDone={(name) => {
            gear.rename(l.id, name)
            setRenaming(false)
          }}
        />
      ) : (
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ flex: 1 }}>
            {loadoutTitle(l)}
          </Typography>
          <Button size="small" onClick={() => setRenaming(true)} data-testid="inventory-loadouts-rename">
            Rename
          </Button>
          <Button size="small" onClick={() => gear.forget({ loadout: l.id })} data-testid="inventory-loadouts-forget">
            Forget
          </Button>
        </Stack>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {l.snapshot === null ? NO_SNAPSHOT : `${String(l.snapshot.slots.length)} equipped, ${asOf(l.snapshot.at, now)}`}
      </Typography>
      {stale !== null && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="inventory-loadouts-stale">
          {stale}
        </Typography>
      )}
    </Stack>
  )
}

/** "Loadouts (n)": every loadout the player named, with Rename and Forget, and a way to add one. */
export function LoadoutGearChip({ gear }: { gear: LoadoutGearView }): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [adding, setAdding] = useState(false)
  const list = useMemo(() => loadoutsByName(gear.state), [gear.state])
  const now = Date.now()
  return (
    <>
      <Chip
        size="small"
        variant="outlined"
        label={`Loadouts (${String(list.length)})`}
        title="What each of your loadouts had equipped in the last export you filed under it, so you can see what it still wears."
        data-testid="inventory-loadouts-chip"
        onClick={(e) => setAnchor(e.currentTarget)}
      />
      {anchor !== null && (
        <Popover open anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
          <Stack spacing={1} sx={{ p: 1.5, width: 380, maxHeight: 460, overflow: 'auto' }} data-testid="inventory-loadouts-list">
            <Typography variant="overline" sx={{ color: 'text.secondary' }}>
              Your loadouts
            </Typography>
            {list.map((l) => (
              <LoadoutRow key={l.id} l={l} gear={gear} now={now} />
            ))}
            {adding ? (
              <NameField
                initial=""
                label="New loadout's name"
                action="Add"
                testId="inventory-loadouts-add"
                onDone={(name) => {
                  gear.add(name)
                  setAdding(false)
                }}
              />
            ) : (
              <Button size="small" onClick={() => setAdding(true)} sx={{ alignSelf: 'flex-start' }} data-testid="inventory-loadouts-add">
                Add a loadout
              </Button>
            )}
            <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }} data-testid="inventory-loadouts-how">
              {HOW_TO_FILE} {TAGS_NOTE}
            </Typography>
          </Stack>
        </Popover>
      )}
    </>
  )
}
