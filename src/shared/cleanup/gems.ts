// cleanup/gems.ts — A LOOSE EXALTATION (fork #59; the owner: "true saving of exaltations is wanted, though you don't need
// healing 2 if you have healing 3"): safe only when an item you wear or keep, or a socketed exaltation, already gives
// everything it can. Pure.

import type { Copy } from './copies'
import { coveredBy, effectsOf, familyWords, type FxHolder, type ItemFx } from './effects'
import type { ItemRowFacts } from '../itemUse'
import { ruleWord, unsettled, type Judge } from './judge'
import type { Verdict } from './reasons'

export interface GemFindings {
  fx: readonly ItemFx[]
  by: readonly (FxHolder | undefined)[]
  verdict: Verdict
}

/** Everything it gives is had elsewhere: safe, unless what has it is loose too, or it is not all known. */
function allHad(fx: readonly ItemFx[], by: readonly (FxHolder | undefined)[], facts: ItemRowFacts, j: Judge): Verdict {
  const loose = by.find((b) => b?.loose === true)
  if (loose !== undefined) return { code: 'effectLoose', x: loose.fx.name }
  if (fx.some((e) => e.type === 'proc')) return { code: 'effectProc' }
  return unsettled(facts, j.world.rules) ?? { code: 'effectHave', x: by[0]?.fx.name }
}

/** It gives something nothing else does. */
function notHad(copy: Copy, { name, classes }: ItemFx, j: Judge): Verdict {
  if (copy.count > 1) return { code: 'effectTwo' }
  if (classes !== undefined && j.world.classes.length > 0 && !classes.some((c) => j.classes.includes(c))) return { code: 'effectClass', x: classes.slice(0, 3).join(' ') }
  return { code: 'bestEffect', x: familyWords(name) }
}

/** What the player's own choices already say of it. */
function heldGem({ held, base }: Copy, j: Judge): Verdict | undefined {
  if (held?.gem === 'Ornament') return { code: 'ornament' }
  if (j.world.kept(`${base} (Exaltation)`)) return { code: 'kept' }
  const label = held?.loadouts?.[0]?.label
  return label === undefined ? undefined : { code: 'loadout', x: label }
}

function gemVerdict(copy: Copy, fx: readonly ItemFx[], by: readonly (FxHolder | undefined)[], j: Judge): Verdict {
  const own = heldGem(copy, j)
  if (own !== undefined) return own
  const facts = j.world.factsOf(copy.held?.item ?? copy.base)
  if (fx.length === 0 || facts === undefined) return { code: 'unknown' }
  const open = fx.find((_e, i) => by[i] === undefined)
  return ruleWord(facts, fx, j) ?? (open === undefined ? allHad(fx, by, facts, j) : notHad(copy, open, j))
}

export function lookGem(copy: Copy, j: Judge): GemFindings {
  const fx = effectsOf(copy.row).filter((e) => e.saveAt !== undefined)
  const by = fx.map((e) => coveredBy(e, j.holders, copy.id))
  return { fx, by, verdict: gemVerdict(copy, fx, by, j) }
}
