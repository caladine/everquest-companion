// inventory/LoadoutGear.tsx — what each class loadout has equipped, on the Inventory tab (fork #43; the rules are
// shared/loadoutGear.ts, the data useLoadoutGear.ts). Two pieces: the "Loadouts (n)" chip, whose list names each
// remembered loadout with the time of its export (so a stale one shows) and forgets one, and says how to add one;
// and the Equipped in column, each loadout wearing the item with its slots and its export's time on hover.

import { useMemo, useState, type JSX } from 'react'
import { Chip, TableCell, Typography } from '@mui/material'
import { SHEET_SLOTS } from '@shared/characterSheet'
import { loadoutKey, loadoutLabel, loadoutsByLabel, type LoadoutTag } from '@shared/loadoutGear'
import { formatAge, formatDateTime } from '../../lib/formatDate'
import { GameCommand } from '../../lib/GameCommand'
import { MarksList, type MarkRow } from '../gear/BisExcluded'
import type { CarryColumn } from './CarryTable'
import { cellText, HELD_COLUMN_LABEL, type HeldCol, type JudgedItem } from './heldItems'
import type { LoadoutGearView } from './useLoadoutGear'

const SLOT_LABEL = new Map(SHEET_SLOTS.map((s) => [s.id, s.label]))
const slotLabel = (id: string): string => SLOT_LABEL.get(id) ?? id

/** "export of 12/18/2026, 12:40 AM (2d ago)": when the snapshot was taken, so a stale one reads stale. */
export const asOf = (at: number, now: number = Date.now()): string => `export of ${formatDateTime(at)} (${formatAge(at, now)})`

/** The hover of an Equipped in cell: each loadout, the slots it wears the item in, and its export's time. */
export function loadoutsTitle(tags: readonly LoadoutTag[], now: number = Date.now()): string | undefined {
  if (tags.length === 0) return undefined
  const lines = tags.map((t) => `${t.label}: ${[...new Set(t.slots.map(slotLabel))].join(', ')}, ${asOf(t.at, now)}`)
  return ['Equipped in these loadouts, as their last export showed:', ...lines].join('\n')
}

export const LOADOUTS_COLUMN: CarryColumn<JudgedItem, HeldCol> = {
  id: 'loadouts',
  label: HELD_COLUMN_LABEL.loadouts,
  title: 'The loadouts that had it equipped in their last export. Loadouts (the chip above) lists them.',
  kind: 'text',
  sortable: true,
  size: 13,
  max: 260,
  cover: 0.9,
  cell: (it) => cellText(it, 'loadouts'),
  draw: (it) => (
    <TableCell data-testid="inventory-loadouts" title={loadoutsTitle(it.loadouts ?? [])} sx={{ fontSize: 13, color: 'text.secondary' }}>
      {cellText(it, 'loadouts')}
    </TableCell>
  )
}

const HOW = (
  <Typography variant="caption" component="div" sx={{ color: 'text.secondary', pt: 0.5 }} data-testid="inventory-loadouts-how">
    To remember a loadout: switch to it in game, type <GameCommand cmd="/who" /> so your log names its classes, then{' '}
    <GameCommand cmd="/outputfile inventory" />. Its equipped items are kept under it, and its next export replaces them. Two
    loadouts with the same classes count as one.
  </Typography>
)

/** "Loadouts (n)": the remembered loadouts and the exports not filed yet, each with a Forget. */
export function LoadoutGearChip({ gear }: { gear: LoadoutGearView }): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const { loadouts, pending } = gear.state
  const rows = useMemo((): MarkRow[] => {
    const now = Date.now()
    return [
      ...loadoutsByLabel(gear.state).map((l) => ({ id: `l:${loadoutKey(l.classes)}`, name: loadoutLabel(l.classes), note: `${String(l.slots.length)} equipped, ${asOf(l.at, now)}` })),
      ...pending.map((p) => ({ id: `p:${String(p.at)}`, name: 'Not filed yet', note: `${asOf(p.at, now)}: no /who named the loadout` }))
    ]
  }, [gear.state, pending])
  const forget = (id: string): void => gear.forget(id.startsWith('l:') ? { loadout: id.slice(2) } : { pending: Number(id.slice(2)) })
  return (
    <>
      <Chip
        size="small"
        variant="outlined"
        label={`Loadouts (${String(loadouts.length)})`}
        title="What each class loadout had equipped in its last export, so you can see what is safe to destroy."
        data-testid="inventory-loadouts-chip"
        onClick={(e) => setAnchor(e.currentTarget)}
      />
      {anchor !== null && (
        <MarksList
          heading="Loadouts remembered"
          anchor={anchor}
          onClose={() => setAnchor(null)}
          rows={rows}
          action={{ label: 'Forget', run: forget }}
          testId="inventory-loadouts"
          icons={false}
          footer={HOW}
        />
      )}
    </>
  )
}
