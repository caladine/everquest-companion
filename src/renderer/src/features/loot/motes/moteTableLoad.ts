// motes/moteTableLoad.ts — each mote and fragment grade's points, off the local item data (lookupItem asks nothing of
// the network), loaded once per window. ONE loader for the mote calculator's feed (usePublishMoteFeed.ts) and the XP
// overlay's Potency row (overlay/XpOverlay.tsx): both preloads carry `lookupItem`, so each window passes its own.

import { useEffect, useState } from 'react'
import { GRADE_COUNT, moteItemName, moteTable, type MoteTable } from '@shared/moteCalc'
import type { ItemKnowledge } from '@shared/types'

const GRADES = Array.from({ length: GRADE_COUNT }, (_, g) => g)
/** Every mote and fragment name, motes first, low grade to high. */
export const MOTE_NAMES = (['m', 'f'] as const).flatMap((fam) => GRADES.map((g) => moteItemName(fam, g)))

let asked: Promise<MoteTable | null> | null = null

/** The table, or null when any grade's item window lacks its numbers (or the lookup fails). */
export function loadMoteTable(lookupItem: (name: string) => Promise<ItemKnowledge>): Promise<MoteTable | null> {
  asked ??= Promise.all(MOTE_NAMES.map((n) => lookupItem(n)))
    .then((all) => {
      const flags = new Map(MOTE_NAMES.map((n, i) => [n, all[i].stats?.flags]))
      return moteTable((n) => flags.get(n))
    })
    .catch(() => null)
  return asked
}

/** The table for a window, asked once `on` (the XP overlay's motes row is shown); null until it lands or when it
 *  cannot be read, so the Potency row is simply absent (overlay/xpRows.ts). */
export function useMoteTable(on: boolean, lookupItem: (name: string) => Promise<ItemKnowledge>): MoteTable | null {
  const [table, setTable] = useState<MoteTable | null>(null)
  useEffect(() => {
    if (!on || table !== null) return undefined
    let live = true
    void loadMoteTable(lookupItem).then((t) => {
      if (live) setTable(t)
    })
    return () => {
      live = false
    }
  }, [on, table, lookupItem])
  return table
}
