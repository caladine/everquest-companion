// quests/QuestPlanBring.tsx — the Plan's "Bring" fold (plan W11, queue item 6, owner 2026-12-22: "Queue it all and do it
// all"): what the plan's open steps need you to carry, by zone in the travel plan's order (shared/quests/questBring.ts).
// Folded by default, its one line "9 things in 4 zones"; open, each zone as the travel plan heads it, then each thing:
// in hand (✓, or the yellow ▲ with where it is), the thing with its item card on hover, and who takes it. A step of a way
// not picked (Optional steps on) is one side of an either/or: its line says "or" and the way picked is on its hover.
// A line opens its step's panel. The look is the Plan page's: QuestFoldCard, the travel plan's zone headers.

import { type JSX, useMemo } from 'react'
import { Box } from '@mui/material'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questAwayTag } from '@shared/quests/questAway'
import { questBringList, questBringSummary, type QuestBringLine, type QuestBringZone } from '@shared/quests/questBring'
import { QUEST_AWAY_COLOR } from './QuestAwayTag'
import type { QuestColors } from './questColors'
import { zoneTint } from './QuestGraphBubbles'
import { QuestFoldCard } from './QuestFoldCard'
import { QuestItemText } from './QuestItemText'
import { useQuestMarkColors } from './questMarkColors'
import { PlanDotRow } from './QuestStepsParts'
import { ZoneNameLink } from './questUi'

const KIND_WORD: Readonly<Record<QuestBringLine['kind'], string>> = { 'hand-in': 'to', container: 'to', key: 'key for' }

function Mark({ l }: { l: QuestBringLine }): JSX.Element {
  const m = useQuestMarkColors()
  const [mark, color, title] = l.away !== undefined ? ['▲', QUEST_AWAY_COLOR, questAwayTag({ place: l.away })] : l.done === true ? ['✓', m.held, 'In hand'] : ['', 'text.secondary', undefined]
  return (
    <Box component="span" aria-hidden title={title} sx={{ width: 14, flex: 'none', textAlign: 'center', color }}>
      {mark}
    </Box>
  )
}

function Line({ l, plan, colors, onNode }: { l: QuestBringLine; plan: readonly string[]; colors: QuestColors; onNode: (key: string) => void }): JSX.Element {
  const or = l.or === undefined ? undefined : `One way of two: you can ${l.or} instead`
  return (
    <Box
      component="button"
      type="button"
      onClick={() => onNode(l.step)}
      title={or}
      data-testid="quest-bring-line"
      data-kind={l.kind}
      data-or={l.or === undefined ? undefined : 'true'}
      sx={{ display: 'flex', gap: 0.75, alignItems: 'baseline', width: '100%', bgcolor: 'transparent', border: 0, py: '2px', pl: 1.5, m: 0, cursor: 'pointer', color: l.or === undefined ? 'text.primary' : 'text.secondary', textAlign: 'left', font: 'inherit', '&:hover .qb-t': { textDecoration: 'underline' } }}
    >
      <Mark l={l} />
      <span>
        {l.or !== undefined && (
          <Box component="span" data-testid="quest-bring-or" sx={{ color: 'secondary.main', mr: 0.5 }}>
            or
          </Box>
        )}
        <span className="qb-t">
          <QuestItemText text={l.label} items={l.items} />
        </span>
        <Box component="span" sx={{ color: 'text.secondary', fontSize: 12 }}>{` · ${KIND_WORD[l.kind]} ${l.to}`}</Box>
        <PlanDotRow qs={l.qs} plan={plan} colors={colors} />
      </span>
    </Box>
  )
}

function Zone({ z, plan, colors, onNode }: { z: QuestBringZone; plan: readonly string[]; colors: QuestColors; onNode: (key: string) => void }): JSX.Element {
  return (
    <Box sx={{ mb: 1 }} data-testid="quest-bring-zone" data-zone={z.zone ?? ''}>
      <Box sx={{ borderLeft: 3, borderColor: z.zone === undefined ? colors.noZone : zoneTint(colors, z.zone), px: 1, py: '2px', mb: 0.25 }}>
        <b>{z.zone === undefined ? 'No fixed zone' : <ZoneNameLink zone={z.zone} />}</b>
      </Box>
      {z.lines.map((l) => (
        <Line key={l.key} l={l} plan={plan} colors={colors} onNode={onNode} />
      ))}
    </Box>
  )
}

/** The fold; nothing when no open step needs anything carried. */
export function QuestPlanBring({ graph, plan, colors, onNode }: { graph: QuestGraph; plan: readonly string[]; colors: QuestColors; onNode: (key: string) => void }): JSX.Element | null {
  const zones = useMemo(() => questBringList(graph), [graph])
  if (zones.length === 0) return null
  const summary = questBringSummary(zones)
  return (
    <Box sx={{ my: 1.25 }}>
      <QuestFoldCard panel="planBring" title="Bring" {...(summary === '' ? {} : { summary })} dense testId="quest-plan-bring">
        <Box sx={{ fontSize: 14, pt: 0.5 }}>
          {zones.map((z) => (
            <Zone key={z.zone ?? ''} z={z} plan={plan} colors={colors} onNode={onNode} />
          ))}
        </Box>
      </QuestFoldCard>
    </Box>
  )
}
