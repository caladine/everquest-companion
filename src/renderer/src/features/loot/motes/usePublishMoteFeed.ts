// motes/usePublishMoteFeed.ts — the mote calculator's feed, written by the main window (shared/moteCalcState.ts): the
// character's motes and fragments from the currency window's screen reads, the Currencies section's own store, and each
// grade's points off its item window's lines, and the void motes held (the export's). The Motes section mounts it while it is on screen, and the app while the
// overlay is open (MoteFeedPublisher.tsx); nothing runs otherwise.

import { useEffect } from 'react'
import { GRADE_COUNT, moteItemName, type MoteFamily } from '@shared/moteCalc'
import type { MoteFeed } from '@shared/moteCalcState'
import { itemCountKey } from '../../../lib/itemName'
import type { CurrencyReads } from '../currencyReads'
import { useCurrencyReads, useCurrencyReadsOwner } from '../useCurrencyReads'
import { useTokenStatus } from '../useTokenStatus'
import { setMoteFeed } from './moteStore'
import { loadMoteTable, MOTE_NAMES } from './moteTableLoad'

const GRADES = Array.from({ length: GRADE_COUNT }, (_, g) => g)

function heldFrom(who: string | null, reads: CurrencyReads): Omit<MoteFeed, 'table' | 'voidHeld'> {
  const row = (fam: MoteFamily): (number | null)[] => GRADES.map((g) => reads[itemCountKey(moteItemName(fam, g))]?.count ?? null)
  const at = Math.max(0, ...MOTE_NAMES.map((n) => reads[itemCountKey(n)]?.at ?? 0))
  return { who, m: row('m'), f: row('f'), ...(at > 0 ? { at } : {}) }
}

export function usePublishMoteFeed(): void {
  const reads = useCurrencyReads()
  const who = useCurrencyReadsOwner()
  const { motesHeld: touched, beyondHeld: beyond } = useTokenStatus().void
  useEffect(() => {
    void loadMoteTable(window.eq.lookupItem).then((table) => {
      if (table !== null) setMoteFeed((now) => ({ ...now, table }))
    })
  }, [])
  useEffect(() => {
    // Until the character is known the last one's counts stand, so nothing blinks to "not read" at launch.
    if (who !== null) setMoteFeed((now) => ({ ...heldFrom(who, reads), voidHeld: { touched, beyond }, table: now.table }))
  }, [who, reads, touched, beyond])
}
