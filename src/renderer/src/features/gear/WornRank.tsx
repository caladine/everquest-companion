// gear/WornRank.tsx: A WORN ITEM'S OWN RANK ON THE BEST IN SLOT CARDS, for the Gear sheet and the Pet Den's (Malkil,
// 2026-12-28; the rule is shared/planner/ownRank.ts): the switch that keeps a higher rank, the tags of a kept rank and of
// one the slider would raise, the hover's line, and what the hover's tier line says when a side is not at the slider.

import type { JSX } from 'react'
import { FormControlLabel, Switch, Typography } from '@mui/material'
import type { GearRow } from '@shared/planner/gear'
import { upgradeTo, type WornRank } from '@shared/planner/ownRank'
import type { CardTag } from './BisTags'
import { plusHead } from './bisText'

/** "Keep higher ranks": off by default, so nobody's sheet changes until they ask (RULES.md rule 23). */
export function KeepRankSwitch({ on, onChange, testId }: { on: boolean; onChange: (on: boolean) => void; testId: string }): JSX.Element {
  return (
    <FormControlLabel
      control={<Switch checked={on} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />}
      label="Keep higher ranks"
      title="An equipped item above the slider's rank is shown and scored at its own rank."
      sx={{ mr: 0 }}
    />
  )
}

/** The slider's note: with the switch on, not everything is at its tier. */
export const KEPT_RANK_NOTE = 'Every item is scored at this tier, but an equipped item of a higher rank keeps its own.'

/** The legend under the cards, both sheets'. */
export const UPGRADE_LEGEND = 'A purple card is already equipped at a lower rank: it can be upgraded to the slider\'s.'

/** The card's rank tag: its own rank kept above the slider, or the rank it can be upgraded to; none when it is at the slider. */
export function rankTags(row: Pick<GearRow, 'ownRank'>, upgrade: { to: number | undefined; from: number | undefined }): CardTag[] {
  if (row.ownRank !== undefined) return [{ label: `at equipped +${String(row.ownRank)}`, color: 'success', title: 'Shown and scored at the rank it is equipped at, above the slider.', testId: 'bis-own-rank' }]
  if (upgrade.to === undefined) return []
  return [{ label: upgradeWords(upgrade.to), color: 'upgrade', title: `Equipped at +${String(upgrade.from ?? 0)}.`, testId: 'bis-can-upgrade' }]
}

const upgradeWords = (to: number): string => `can be upgraded to +${String(to)}`

/** The hover's line under the worn item, `row` when it is the hovered one too; nothing when it is another or not below the slider. */
export function UpgradeLine({ row, worn, plus }: { row: GearRow | undefined; worn: WornRank | undefined; plus: number }): JSX.Element | null {
  const to = row === undefined ? undefined : upgradeTo(row, worn, plus)
  if (to === undefined) return null
  return <Typography variant="caption" sx={{ color: 'upgrade.main' }} data-testid="bis-upgrade-line">{`Equipped at +${String(worn?.tier ?? 0)}, ${upgradeWords(to)}.`}</Typography>
}

/** The hover's tier line when a side is read at its own rank; undefined when both are at the slider (`plusNote` says it). */
export function ownRankHead({ plus, amplified, ...rows }: { plus: number; amplified?: boolean; best: GearRow | undefined; worn: GearRow | undefined }): string | undefined {
  const [best, worn] = [rows.best?.ownRank, rows.worn?.ownRank]
  if (best === undefined && worn === undefined) return undefined
  if (best === worn) return `Both at +${String(best)}, the rank equipped`
  const side = (own: number | undefined): string => (own === undefined ? plusHead(plus, amplified).replace(/^Both at /, '') : `+${String(own)} (its equipped rank)`)
  return `Best at ${side(best)}, equipped at ${side(worn)}`
}
