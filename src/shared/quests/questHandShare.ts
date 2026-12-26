// shared/quests/questHandShare.ts - the hand-ins the log shows, shared among a quest's hand steps that take the same item
// to the same NPC: one Brass Earring given to an elven slave is one of Taskmaster Earring's three, not all three. Pure.
//
// Each copy counts for one step, in the page's step order; a step the player unticked takes none. An earlier step keeps
// the copies it has so far (one canine of Drolvarg Teeth's first three is not the fourth). A step taking more things goes
// first, since its other items prove it. LEFT OUT, each such step read on its own as before:
//   - a list of options, and another way to an item a sibling gives (`questOtherWayKeys`): the log cannot tell which;
//   - an item the NPC hands back: the same copy goes to the next step.
// A step drawn as one node per item it gives (the Lottery Ticket) is one hand-in.

import type { QuestGraphNode } from './questGraphTypes'
import { nodeTickOf } from './questProgressStore'
import { handInKey, questOtherWayKeys, sinceOf, type StateCtx } from './questState'

export interface HandShareInput {
  sc: StateCtx
  /** the pages that are a list of options */
  options: ReadonlySet<string>
  /** where on its page the step a node was built from is */
  orderOf: (n: QuestGraphNode) => number
}

/** One hand-in of a page: its nodes (several when it is drawn apart), its place there and how many items it takes. */
interface Hand {
  nodes: QuestGraphNode[]
  order: number
  items: number
}

/** A page's hand steps to one NPC (its name in lower case). */
interface PageNpc {
  page: string
  npc: string
  nodes: QuestGraphNode[]
}

const stepKey = (n: QuestGraphNode): string => (n.step === undefined ? n.key : `${n.step.page}|${n.step.id}`)

/** What a node hands over in all, by item key. */
function asks(n: QuestGraphNode, sc: StateCtx): Map<string, number> {
  const out = new Map<string, number>()
  for (const g of n.gives ?? []) {
    const key = handInKey(g.item, sc)
    out.set(key, (out.get(key) ?? 0) + (g.count ?? 1) * Math.max(1, n.need))
  }
  return out
}

/** The items the NPC hands back in `nodes`: one the step gives and yields, or one a step takes from an earlier hand-in
 *  with no step that gets it another copy (questCameBack.ts). */
function handedBack(nodes: readonly QuestGraphNode[], byKey: ReadonlyMap<string, QuestGraphNode>, sc: StateCtx): Set<string> {
  const out = new Set<string>()
  for (const n of nodes) {
    const kids = n.kids.flatMap((k) => byKey.get(k) ?? [])
    const got = (x: QuestGraphNode): string[] => (x.yields ?? [x.item ?? '']).map((i) => handInKey(i, sc))
    for (const key of asks(n, sc).keys()) {
      const again = kids.some((k) => k.kind === 'hand' && asks(k, sc).has(key)) && !kids.some((k) => got(k).includes(key))
      if (again || got(n).includes(key)) out.add(key)
    }
  }
  return out
}

/** One NPC's hand-ins of one page, the one with more items first, then in step order. */
function handsOf(nodes: readonly QuestGraphNode[], x: HandShareInput): Hand[] {
  const by = new Map<string, Hand>()
  for (const n of nodes) {
    const key = stepKey(n)
    const h = by.get(key)
    if (h === undefined) by.set(key, { nodes: [n], order: x.orderOf(n), items: asks(n, x.sc).size })
    else h.nodes.push(n)
  }
  return [...by.values()].sort((a, b) => b.items - a.items || a.order - b.order)
}

/** One NPC's hand steps on one page: the keys of those the log has too few copies left for. */
function shortAt({ page, npc, nodes }: PageNpc, byKey: ReadonlyMap<string, QuestGraphNode>, x: HandShareInput): string[] {
  const { sc } = x
  const hands = handsOf(nodes, x)
  if (hands.length < 2) return []
  const after = sinceOf([page], sc)
  const back = handedBack(nodes, byKey, sc)
  const left = new Map<string, number>()
  for (const h of sc.evidence.handIns) {
    const key = handInKey(h.item, sc)
    if (h.ts > after && h.npc.toLowerCase() === npc && !back.has(key)) left.set(key, (left.get(key) ?? 0) + h.count)
  }
  const short: string[] = []
  for (const h of hands) {
    const wants = h.nodes.map((n) => [...asks(n, sc)].filter(([key]) => !back.has(key)))
    h.nodes.forEach((n, i) => {
      if (wants[i].some(([key, count]) => (left.get(key) ?? 0) < count)) short.push(n.key)
    })
    // nothing of one of its items left: the copies of the others went to another step
    if (wants.flat().some(([key]) => (left.get(key) ?? 0) <= 0)) continue
    const took = new Map<string, number>()
    for (const [key, count] of wants.flat()) took.set(key, Math.max(took.get(key) ?? 0, count))
    for (const [key, count] of took) left.set(key, Math.max(0, (left.get(key) ?? 0) - count))
  }
  return short
}

/** The hand steps the log has no copies left for, once the steps before them took theirs. */
export function questHandsShort(nodes: readonly QuestGraphNode[], byKey: ReadonlyMap<string, QuestGraphNode>, x: HandShareInput): Set<string> {
  if (x.sc.evidence.handIns.length === 0) return new Set()
  const otherWays = new Set(nodes.flatMap((n) => [...questOtherWayKeys(n, (key) => byKey.get(key))]))
  const groups = new Map<string, PageNpc>()
  for (const n of nodes) {
    if (n.kind !== 'hand' || !n.npc || !n.gives?.length || otherWays.has(n.key) || nodeTickOf(n, x.sc.ticks) === false) continue
    const npc = n.npc.toLowerCase()
    for (const page of n.own.filter((p) => !x.options.has(p))) {
      const key = `${page}|${npc}`
      const g = groups.get(key)
      if (g === undefined) groups.set(key, { page, npc, nodes: [n] })
      else g.nodes.push(n)
    }
  }
  return new Set([...groups.values()].flatMap((g) => shortAt(g, byKey, x)))
}
