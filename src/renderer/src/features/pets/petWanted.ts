// pets/petWanted.ts — THE WANTED FOCUS FAMILIES ON THE PET'S GEAR (owner, 2026-12-17, "uh sure" to
// the Pets tab getting the Character tab's wanted-focus picker and priority, per character, for the
// pet's sockets). The same engine and the same words as the player's board: the pet's open Focus
// sockets become a board (`SocketHostCell`s), the gems you could put there become the owned list,
// and `socketOptimize.planBoardFor` seats the wanted families first in your order; the steps are
// `socketPlanSteps.planSteps`, kept to the wanted ones (the rest of the pet's focus layout is not
// advice anyone asked for). Pure and node-tested (tests/petWanted.test.mts).
//
// What differs from the player's board, each for a stated reason:
//   - Only the Focus sockets that are open (the item's +N reached Focus). A focus on pet gear is
//     shown as "likely helps you, not the pet (unverified)" (petExalt.socketVerdict), so who it can
//     help is still the player's classes: the loadout is yours.
//   - The pet wears what it is given, so the host item's class list is not checked (an unknown
//     host, `itemKey: ''`); the gem's own slots must still include the item's slot.
//   - Gems socketed in gear you wear are in force on you and are not offered, nor the copies your
//     own board's plan (the Character tab) puts in your gear: loose ones, ones in gear you do not
//     wear, and the ones a readout or a note puts on the pet already.

import type { GearRow } from '../../../../shared/planner/gear'
import type { OwnedExaltation } from '../../../../shared/characterSheet'
import { ownershipKey } from '../../../../shared/planner/ownership'
import { gemsOffYou, type OwnedGem, type PetExaltItem } from '../../../../shared/pets/petExalt'
import { bestEffectFor, type Loadout } from '../character/exaltationAudit'
import { planBoardFor } from '../character/socketOptimize'
import { planSteps, type PlanStep } from '../character/socketPlanSteps'
import type { SocketHostCell } from '../character/socketRecommend'

/** The gem a pet item's Focus socket holds, as far as the app knows: null when empty or unknown. */
function focusGem(it: PetExaltItem): { open: boolean; gem: string | null } {
  const s = it.sockets.find((x) => x.kind === 'Focus')
  if (s === undefined || s.content.state === 'closed') return { open: false, gem: null }
  const c = s.content
  if (c.state === 'gem') return { open: true, gem: c.gem.name }
  if (c.state === 'noted') return { open: true, gem: c.gem }
  return { open: true, gem: null }
}

/** The pet's open Focus sockets as a board the optimizer reads. */
export function petFocusHosts(items: readonly PetExaltItem[]): SocketHostCell[] {
  const out: SocketHostCell[] = []
  for (const it of items) {
    const { open, gem } = focusGem(it)
    if (!open) continue
    out.push({
      cellId: `pet:${it.cand.id}`,
      cellLabel: `pet slot ${String(it.order)}`,
      item: it.cand.label,
      type: 'Focus',
      slot: it.slot,
      itemKey: '',
      currentKey: gem === null ? null : ownershipKey(gem),
      currentName: gem
    })
  }
  return out
}

/** The gems the pet's board may spend: not the ones in force on you, not the ones your own plan
 *  puts in your gear (`spentByYou`, the Character tab's placements), plus the ones a readout or a
 *  note puts in the pet's own Focus sockets (a gem in a copy you hold is in `gems` already). */
export function petOwned(gems: readonly OwnedGem[], items: readonly PetExaltItem[], spentByYou: readonly string[] = []): OwnedExaltation[] {
  const owe = owedByYou(gems, spentByYou)
  const out: OwnedExaltation[] = []
  for (const g of gemsOffYou(gems)) {
    const k = ownershipKey(g.name)
    const due = owe.get(k) ?? 0
    if (due > 0) owe.set(k, due - 1)
    else out.push({ name: g.name, key: k, where: g.where, socketed: false })
  }
  return [...out, ...notedOnPet(items)]
}

/** How many copies of each gem your own plan takes beyond the ones already in your worn gear: its
 *  seats are met from those first, and only the rest come out of the loose ones. */
function owedByYou(gems: readonly OwnedGem[], spentByYou: readonly string[]): Map<string, number> {
  const owe = new Map<string, number>()
  for (const name of spentByYou) owe.set(ownershipKey(name), (owe.get(ownershipKey(name)) ?? 0) + 1)
  for (const g of gems) {
    const k = ownershipKey(g.name)
    const due = owe.get(k) ?? 0
    if (g.host?.worn === true && due > 0) owe.set(k, due - 1)
  }
  return owe
}

/** The gems a readout or a note puts in the pet's own Focus sockets. */
function notedOnPet(items: readonly PetExaltItem[]): OwnedExaltation[] {
  const out: OwnedExaltation[] = []
  for (const it of items) {
    const c = it.sockets.find((x) => x.kind === 'Focus')?.content
    if (c?.state === 'noted' && c.gem !== null) out.push({ name: c.gem, key: ownershipKey(c.gem), where: `${it.cand.label} on your pet`, socketed: true })
  }
  return out
}

export interface PetWantedInput {
  items: readonly PetExaltItem[]
  gems: readonly OwnedGem[]
  rows: readonly GearRow[]
  loadout: Loadout
  wanted: readonly string[]
  /** the gem names your own board's plan places (socketOptimize `Placement.gemName`) */
  spentByYou?: readonly string[]
}

/** The wanted families' steps on the pet's gear: put, keep, or the one reason it did not seat. */
export function petWantedSteps({ items, gems, rows, loadout, wanted, spentByYou = [] }: PetWantedInput): PlanStep[] {
  if (wanted.length === 0) return []
  const sockets = petFocusHosts(items)
  const owned = petOwned(gems, items, spentByYou)
  const plan = planBoardFor({ owned, rows, loadout, sockets, wanted })
  const steps = planSteps(plan, sockets, owned).filter((s) => s.kind !== 'out' && s.wanted !== undefined)
  return steps.map((s) => (s.kind === 'wantedMissing' && s.status === 'none' && s.why === undefined ? spentStep(s, gems, spentByYou) : s))
}

/** "You own none" on the pet's board when you DO own one, and your own plan spends it: say that. */
function spentStep(step: Extract<PlanStep, { kind: 'wantedMissing' }>, gems: readonly OwnedGem[], spentByYou: readonly string[]): PlanStep {
  const spent = new Set(spentByYou.map(ownershipKey))
  const gem = gems.find((g) => spent.has(ownershipKey(g.name)) && bestEffectFor(g.row, 'Focus')?.family === step.family)
  return gem === undefined ? step : { ...step, why: { kind: 'yours', gemName: gem.name } }
}
