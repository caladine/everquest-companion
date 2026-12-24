// gear/DonorCompare.tsx — WHAT THE PICKED DONOR IS WORTH, under the item card's Donor box (owner, 2026-12-23, on the
// wiki's donor panel: "Any inspiration we can take from the wiki"; "Build what you think").
//
// Two buttons and two lines. Best damage picks `bestDamageDonor` (keeps every class, in the game); when nothing beats the
// item's own exaltation it says so instead of a button that does nothing. Use own clears the donor. With another item's
// exaltation picked: the DMG against its own ("25 → 27 DMG, +2 (+8%) vs its own"), then every other gain and loss. The
// numbers are donorPick.ts's; the classes it takes away are the item window's to say (`narrowedClassesMark`).

import { useMemo, type JSX } from 'react'
import { Box, Button, Typography } from '@mui/material'
import type { GearRow } from '@shared/planner/gear'
import { bestDamageDonor, donorChanges, signedText, type DonorDamage, type DonorFitted } from './donorPick'

export interface DonorCompareProps {
  /** the item on the card */
  host: GearRow
  fitted: readonly DonorFitted[]
  /** the donor's name; undefined is the item's own exaltation */
  donor: string | undefined
  /** its row; undefined for a name the box does not offer */
  donorRow: GearRow | undefined
  onPick: (name: string | undefined) => void
  testId: string
}

/** `25 → 27 DMG, +2 (+8%) vs its own`. */
function DamageLine({ damage, testId }: { damage: DonorDamage; testId: string }): JSX.Element {
  const own = damage.dmg - damage.vsOwn
  const pct = own > 0 ? ` (${signedText(Math.round((damage.vsOwn / own) * 100))}%)` : ''
  return (
    <Typography variant="body2" data-testid={`${testId}-donor-damage`} sx={{ fontWeight: 600 }}>
      {damage.vsOwn === 0 ? (
        `${String(damage.dmg)} DMG, same as its own`
      ) : (
        <>
          {own} → {damage.dmg} DMG,{' '}
          <Box component="span" sx={{ color: damage.vsOwn > 0 ? 'success.main' : 'error.main' }}>
            {signedText(damage.vsOwn)}
            {pct}
          </Box>{' '}
          vs its own
        </>
      )}
    </Typography>
  )
}

function Changes({ host, donorRow, testId }: { host: GearRow; donorRow: GearRow; testId: string }): JSX.Element {
  const changes = useMemo(() => donorChanges(host, donorRow), [host, donorRow])
  return (
    <Typography variant="caption" component="div" data-testid={`${testId}-donor-changes`} sx={{ color: 'text.secondary', lineHeight: 1.5 }}>
      {changes.length === 0 ? 'Nothing else changes vs its own' : 'Also vs its own: '}
      {changes.map((c, i) => (
        <span key={c.label}>
          {i > 0 && ', '}
          <Box component="span" sx={{ color: c.delta > 0 ? 'success.main' : 'error.main', whiteSpace: 'nowrap' }}>
            {signedText(c.delta)} {c.label}
          </Box>
        </span>
      ))}
    </Typography>
  )
}

export function DonorCompare({ host, fitted, donor, donorRow, onPick, testId }: DonorCompareProps): JSX.Element {
  const best = useMemo(() => bestDamageDonor(fitted), [fitted])
  const weapon = useMemo(() => fitted.some((d) => d.damage !== undefined), [fitted])
  const damage = donor === undefined ? undefined : fitted.find((d) => d.choice.name === donor)?.damage
  const other = donorRow !== undefined && donorRow.key !== host.key
  return (
    <Box sx={{ flexBasis: '100%', minWidth: 0 }} data-testid={`${testId}-donor-compare`}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        {best !== undefined && best.choice.name !== donor && (
          <Button size="small" variant="outlined" onClick={() => onPick(best.choice.name)} data-testid={`${testId}-donor-best`} title={`${best.choice.name}: the most DMG of the items that are out and keep every class of this one`}>
            Best damage
          </Button>
        )}
        {weapon && best === undefined && (
          <Typography variant="caption" data-testid={`${testId}-donor-own-best`} sx={{ color: 'text.secondary' }}>
            No other item that keeps its classes gives more damage than its own.
          </Typography>
        )}
        {donor !== undefined && (
          <Button size="small" onClick={() => onPick(undefined)} data-testid={`${testId}-donor-own`} title="Back to the item's own exaltation">
            Use own
          </Button>
        )}
      </Box>
      {other && damage !== undefined && <DamageLine damage={damage} testId={testId} />}
      {other && <Changes host={host} donorRow={donorRow} testId={testId} />}
    </Box>
  )
}
