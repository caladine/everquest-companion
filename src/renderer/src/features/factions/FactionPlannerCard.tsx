// factions/FactionPlannerCard.tsx — the Faction Planner's card (Malkil's idea, owner-approved 2026-12-07; the mockup's
// "Turn-in planner" / "Kill planner"): the planned faction (the page's Faction picker, FactionPlannerPick.tsx, which
// replaced the card's own picker over the factions this one turn-in raised: owner 2026-12-07), how many (a slider,
// To max by default, and a To max button), the left box the caller fills (Buy for a quest, Kill for a mob) and "After": every faction it moves and where that many leave it, capped at max and
// floored at -2000. The math is shared/factionPlanner.ts; the standings are the Factions tab's live rows.

import { fmtCount } from '../../../../shared/fmtCount'
import { type JSX, type ReactNode, useState } from 'react'
import { Box, Button, Slider, Stack, Typography } from '@mui/material'
import { plannerAfter, plannerAfterWords, plannerPicks, plannerRungs, plannerToMax, plannerToReach, type PlanAfter, type PlanSide } from '@shared/factionPlanner'
import { sameFaction } from '@shared/quests/questFactionNames'
import { CONSIDER_FACTION_LABEL } from '@shared/considerFaction'
import Tooltip from '../../lib/Tooltip'
import { FACTION_TIER_FLOORS } from './factionTiers'

const small = { fontSize: 13, color: 'text.secondary' } as const
const BOX = { p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'action.hover', minWidth: 0 } as const
const signed = (n: number): string => (n > 0 ? `+${fmtCount(n)}` : fmtCount(n))

/** How far the slider runs when no count to max can be said (the standing or the change is unknown). */
const NO_MAX_RANGE = 100

export interface PlannerCardProps {
  /** "Turn-in planner" / "Kill planner" */
  title: string
  /** "turn-in" / "kill": the unit the count and the per-line speak in */
  unit: string
  /** what is planned, for the line ("the Bat Wing turn-in", "killing a Teir'Dal infiltrator") */
  doing: string
  /** every faction it moves (`plannerSides`) */
  sides: readonly PlanSide[]
  /** the planned faction (the page's Faction picker); a turn-in that does not raise it plans its first raise */
  faction: string
  /** the left box for `count` (Buy or Kill) */
  left: (count: number) => ReactNode
  /** a note under the card: where the change per turn-in comes from */
  note?: string
  /** the right-hand column (below on a narrow window): the minimap (FactionPlannerMap.tsx); it may render nothing */
  aside?: ReactNode
}

/** The card's two columns: the plan, and the aside beside it from `lg` up, under it below that. An aside that
 *  renders nothing leaves no column and no frame (`:empty`). */
const COLUMNS = { display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'minmax(0,1fr) auto' } } as const
const ASIDE = {
  '&:empty': { display: 'none' },
  borderColor: 'divider',
  borderTop: { xs: 1, lg: 0 },
  borderLeft: { xs: 0, lg: 1 },
  mt: { xs: 2, lg: 0 },
  ml: { xs: 0, lg: 2 },
  pt: { xs: 2, lg: 0 },
  pl: { xs: 0, lg: 2 }
} as const

function AfterLine({ a }: { a: PlanAfter }): JSX.Element {
  const color = a.state === 'max' ? 'success.main' : a.up ? 'text.primary' : 'error.main'
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', fontSize: 14 }} data-testid="planner-after-line" data-faction={a.faction}>
      <span>
        {a.faction}
        {a.each !== undefined && (
          <Box component="span" sx={{ ...small, ml: 0.75 }}>
            {signed(a.each)} each
          </Box>
        )}
      </span>
      <Box component="span" sx={{ color, fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }} title={a.from === undefined ? undefined : `now ${fmtCount(a.from)}`}>
        {plannerAfterWords(a)}
      </Box>
    </Stack>
  )
}

/** What the count follows: To max (null), a rung's floor (it follows the standing as the log moves it), or a number. */
type Goal = null | { floor: number } | { count: number }

/** The hover on a rung button: the floors are the classic thresholds (factionTiers.ts header), not measured here. */
const RUNG_TIP = 'Turn-ins to reach this /con rung. The rung floors are the classic EverQuest ones, not measured on Legends.'

/** "To amiable", "To kindly", "To warmly", "To ally": the rungs between the standing and the max (queue item 8, owner
 *  2026-12-22: turn-ins to max or to a chosen tier). Nothing when no rung is left below the max. */
function RungButtons({ side, goal, onGoal }: { side: PlanSide | undefined; goal: Goal; onGoal: (g: Goal) => void }): JSX.Element | null {
  const rungs = plannerRungs(side, FACTION_TIER_FLOORS)
  if (rungs.length === 0) return null
  return (
    <Stack direction="row" spacing={1} data-testid="planner-rungs">
      {rungs.map((r) => {
        const on = goal !== null && 'floor' in goal && goal.floor === r.floor
        return (
          <Tooltip key={r.faction} title={RUNG_TIP}>
            <Button size="small" variant={on ? 'contained' : 'outlined'} onClick={() => onGoal({ floor: r.floor })} data-testid="planner-torung" data-rung={r.faction}>
              To {CONSIDER_FACTION_LABEL[r.faction]}
            </Button>
          </Tooltip>
        )
      })}
    </Stack>
  )
}

/** The count a goal means now; undefined when it cannot be said. */
function goalCount(side: PlanSide | undefined, goal: Goal): number | undefined {
  if (goal === null) return plannerToMax(side)
  return 'floor' in goal ? plannerToReach(side, goal.floor) : goal.count
}

/** "Raise Keepers of the Art (-60 → max) by the Bat Wing turn-in: +5 a turn-in" */
function planLine(side: PlanSide | undefined, doing: string, unit: string): string {
  if (side === undefined) return `Nothing it raises can be planned: the page states no raise.`
  const from = side.row === undefined ? 'not in your export' : `${fmtCount(side.row.standing)} → max`
  const per = side.each === undefined ? 'the page states no amount' : `${signed(side.each)} a ${unit}`
  return `Raise ${side.faction} (${from}) by ${doing}: ${per}`
}

export default function FactionPlannerCard(p: PlannerCardProps): JSX.Element {
  const picks = plannerPicks(p.sides)
  const side = picks.find((s) => sameFaction(s.faction, p.faction)) ?? picks[0]
  // null: To max; a rung: to its floor (both follow the standing as the log moves it); else the slider's number
  const [goal, setGoal] = useState<Goal>(null)
  const toMax = plannerToMax(side)
  const n = Math.max(1, goalCount(side, goal) ?? toMax ?? 1)
  const top = Math.max(1, toMax ?? NO_MAX_RANGE, n)
  return (
    <Box data-testid="planner-card" data-faction={side?.faction ?? p.faction} sx={{ ...BOX, bgcolor: 'background.paper', p: 2, ...COLUMNS }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h6" component="h3" sx={{ fontSize: 17 }}>
          {p.title}
        </Typography>
        <Typography sx={small} data-testid="planner-line">
          {planLine(side, p.doing, p.unit)}
        </Typography>
        <Typography sx={{ ...small, mt: 1.5 }}>How many {p.unit}s</Typography>
        <Slider size="small" min={1} max={top} value={n} onChange={(_e, v: number | number[]) => setGoal({ count: typeof v === 'number' ? v : (v[0] ?? 1) })} aria-label={`how many ${p.unit}s`} sx={{ maxWidth: 520 }} data-testid="planner-slider" />
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <Typography sx={{ fontSize: 22, fontWeight: 700, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }} data-testid="planner-count">
            {fmtCount(n)}
          </Typography>
          <Button size="small" variant="outlined" disabled={toMax === undefined} onClick={() => setGoal(null)} data-testid="planner-tomax">
            To max
          </Button>
          <RungButtons side={side} goal={goal} onGoal={setGoal} />
          {toMax === undefined && <Typography sx={small}>No count to max: the standing or the change is unknown.</Typography>}
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(0,1fr)' }, gap: 1.5, mt: 1.5 }}>
          <Box sx={BOX}>{p.left(n)}</Box>
          <Box sx={BOX} data-testid="planner-after">
            <Typography sx={small}>After</Typography>
            {plannerAfter(p.sides, n).map((a) => (
              <AfterLine key={a.faction} a={a} />
            ))}
          </Box>
        </Box>
        {p.note !== undefined && p.note !== '' && (
          <Typography sx={{ ...small, fontSize: 12, mt: 1 }} data-testid="planner-note">
            {p.note}
          </Typography>
        )}
      </Box>
      <Box sx={ASIDE}>{p.aside}</Box>
    </Box>
  )
}
