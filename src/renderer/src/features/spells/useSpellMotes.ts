// spells/useSpellMotes.ts - WHAT THE MOTE CALCULATOR KNOWS, FOR THE SPELL SETS PAGE (owner, 2026-12-27: "i need to know
// how many of what i have i need to dump in"). The calculator's own feed and counts (features/loot/motes): each
// grade's points off the item data, and what the player holds from the Currencies window, a typed count over a read
// one. The page keeps the feed current while it is open, as the Motes section does. The sums are shared/spellMotes.ts.

import { useMemo } from 'react'
import { bothHeld } from '@shared/moteCalcState'
import type { SpellMoteInputs } from '@shared/spellMotes'
import { useMoteCalc, useMoteFeed } from '../loot/motes/moteStore'
import { usePublishMoteFeed } from '../loot/motes/usePublishMoteFeed'

/** The table and the player's counts; null until the item data answers. `held` is null while no count is read or typed. */
export function useSpellMotes(): SpellMoteInputs | null {
  usePublishMoteFeed()
  const feed = useMoteFeed()
  const calc = useMoteCalc()
  return useMemo(() => {
    if (feed.table === null) return null
    const held = bothHeld(calc, feed)
    return { table: feed.table, held: held.blank ? null : { m: held.m.counts, f: held.f.counts } }
  }, [feed, calc])
}
