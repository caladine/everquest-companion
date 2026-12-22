// shared/quests/questBring.ts — the Plan's "Bring" list (plan W11, queue item 6, owner 2026-12-22: "Queue it all and do
// it all"): what the plan's open steps need you to CARRY when you go, by zone in the route order the travel plan already
// has (questPlan.ts `questZoneGroups`). Three kinds, each from the graph, nothing guessed:
//   hand-in    what a give step hands over, its coin first (questTakes.ts, the step's own "1 of 3 in hand" list);
//   container  the container a combine step is made in (`QuestGraphNode.container`);
//   key        an item named a key that a step needs first but does not hand over (questGraphView.ts `questBringSplit`'s
//              `first`): a key you keep and carry to the step.
// A step of a way not picked (Optional steps on, `QuestGraph.orSteps`) is listed as one side of an either/or (`or`), never
// as more to carry. Pure; node-tested (tests/questsBring.test.mts). Drawn by QuestPlanParts.tsx `QuestBring`.

import type { QuestAwayPlace } from './questAway'
import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { questBringSplit } from './questGraphView'
import { questNodeItems } from './questItemCard'
import { questNodeFinished } from './questLegend'
import { questZoneGroups } from './questPlan'
import { questTakes } from './questTakes'

export type QuestBringKind = 'hand-in' | 'container' | 'key'

export interface QuestBringLine {
  /** unique in the list: the step's key and what it is */
  key: string
  /** the step it is for (opens its panel) */
  step: string
  kind: QuestBringKind
  /** "Torn Papers ×2", "1000 platinum", "Sewing Kit" */
  label: string
  /** who or what takes it: the NPC, or "combine" */
  to: string
  /** in hand: its own step is done or held (hand-ins only; a container or key is not tracked, so it claims nothing) */
  done?: boolean
  /** held, but not on you (questAway.ts) */
  away?: QuestAwayPlace
  /** one side of an either/or: the way picked instead, in words */
  or?: string
  /** the plan quests the step serves */
  qs: readonly string[]
  /** the item names the label may hold, for their cards (questItemCard.ts `questNodeItems`) */
  items: readonly string[]
}

export interface QuestBringZone {
  /** undefined = "No fixed zone" (last, as in the travel plan) */
  zone?: string
  lines: QuestBringLine[]
}

const KEY_WORD = /\bkey\b/i

type Bare = Omit<QuestBringLine, 'items'>

function handIns(n: QuestGraphNode, g: QuestGraph): Bare[] {
  const takes = questTakes(n, g.byKey)
  // a hand-in whose items no step of the graph gives (the page names them, nothing gets them): its own list, nothing claimed
  if (takes.length === 0) {
    return (n.gives ?? []).map((x) => ({ key: `${n.key}|${x.item.toLowerCase()}`, step: n.key, kind: 'hand-in' as const, label: x.item + ((x.count ?? 1) > 1 ? ` ×${String(x.count)}` : ''), to: n.npc ?? 'the NPC', qs: n.qs }))
  }
  return takes.map((t) => ({
    key: `${n.key}|${t.key}`,
    step: n.key,
    kind: 'hand-in',
    label: t.label,
    to: n.npc ?? 'the NPC',
    done: t.done,
    ...(t.away === undefined ? {} : { away: t.away }),
    qs: n.qs
  }))
}

function container(n: QuestGraphNode): Bare[] {
  if (n.kind !== 'combine' || n.container === undefined || n.container === '') return []
  return [{ key: `${n.key}|container`, step: n.key, kind: 'container', label: n.container, to: 'combine', qs: n.qs }]
}

function keys(n: QuestGraphNode, g: QuestGraph): Bare[] {
  return questBringSplit(n, g.byKey).first.flatMap(([, , item]) =>
    item !== undefined && KEY_WORD.test(item) ? [{ key: `${n.key}|key|${item.toLowerCase()}`, step: n.key, kind: 'key' as const, label: item, to: n.npc ?? 'this step', qs: n.qs }] : []
  )
}

/** What one open step needs carried to it. */
function linesOf(n: QuestGraphNode, g: QuestGraph): QuestBringLine[] {
  if (questNodeFinished(n.state)) return []
  const or = g.orSteps?.[n.key]
  const items = questNodeItems(n)
  return [...(n.kind === 'hand' ? handIns(n, g) : []), ...container(n), ...keys(n, g)].map((l) => ({ ...l, items: l.kind === 'hand-in' ? items : [...items, l.label], ...(or === undefined ? {} : { or }) }))
}

/** The Bring list: each zone of the travel plan in its order, the things to carry there; zones with nothing left out. */
export function questBringList(g: QuestGraph): QuestBringZone[] {
  return questZoneGroups(g).flatMap((z) => {
    const lines = z.keys.flatMap((k) => {
      const n = g.byKey.get(k)
      return n === undefined ? [] : linesOf(n, g)
    })
    return lines.length === 0 ? [] : [{ ...(z.zone === undefined ? {} : { zone: z.zone }), lines }]
  })
}

/** The fold's closed line: "9 things in 4 zones" (the either/or lines not counted, they are a choice); '' for none. */
export function questBringSummary(zones: readonly QuestBringZone[]): string {
  const lines = zones.flatMap((z) => z.lines.filter((l) => l.or === undefined))
  if (lines.length === 0) return ''
  const n = new Set(zones.filter((z) => z.lines.some((l) => l.or === undefined)).map((z) => z.zone ?? '')).size
  return `${String(lines.length)} ${lines.length === 1 ? 'thing' : 'things'} in ${String(n)} ${n === 1 ? 'zone' : 'zones'}`
}
