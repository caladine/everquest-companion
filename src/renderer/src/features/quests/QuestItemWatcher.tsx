// quests/QuestItemWatcher.tsx — the quest item warning (plan D31, owner 2026-12-02: "some sort of loot
// warning (drops, pickup, vendor offered to buy) so the user doesn't accidently sell somethihng they
// need"; "(fro tracked quests only)"). It renders nothing. It builds the plan's graph exactly as the
// Quests tab does, reads what the plan still needs (shared/quests/questLootWarn.ts) and, for each new
// thing the log says happened to such an item, writes one line for the Event log and the Quests
// overlay's Status section (owner, 2026-12-02: "a message in the Event log"; questItemLogStore.ts) and
// fires one of three app-signal alerts through the Alerts tab's own machinery (its on/off, its banner,
// its history, and a sound only if the player turned one on: they ship silent):
//   a loot, an auto-sale on loot, a destroy   the loot module's new rows (the Sky reconcile's input,
//                                             so the held count already includes them)
//   a merchant's offer                        main's push (main/questLootWatch.ts), before any sale
//   a sale to a merchant                      the launch's sales ledger (useQuestSales.ts), already
//                                             taken off the held count by the evidence
// Only rows newer than the last look and at most two minutes old are news: a replay never warns. An
// item the plan already has enough of is no news at all: no line, no alert (questItemWarning).
//
// THE EPIC KEEP LIST (owner, 2026-12-04: "yes, any epic, configurable"; shared/quests/questEpicKeep.ts)
// warns the same way for an epic's item outside the plan, in the epic list's words. An item the plan's
// open steps need is the plan's alone (one warning, never two); an epic in the plan is the plan's.
//
// AppCelebrations mounts it lazily while the plan holds a quest or the epic keep list is on (the
// default); with an empty plan and the list off nothing loads.
//
// NOTHING IS BUILT UNTIL THERE IS NEWS (efficiency review 2026-12-03, #4). It used to build the Sky
// reconcile, the evidence and the plan graph on every loot push, on any tab, and copy and sort the
// 11k-row ledger to find the new rows. Now it holds only the inputs (window-wide snapshots, so holding
// them costs nothing) and reads the loot ledger from where the last look stopped (`freshTail`). Only
// when a fresh row arrives does it load the quest data (the first time), ask which items the plan can
// need at all (`planItemKeys`, once per plan), and, when the row's item is one of them, build the
// evidence and the plan graph (the window's shared slots: free when the tab or the overlay feed has
// built them for this push) and warn. A loot of an item the plan never takes builds nothing.
// Standings play no part in what the plan still needs (a gate's standing makes it met, never done),
// so it asks main for no faction evidence: it takes whatever report the window already holds.

import { type JSX, useEffect, useRef, useState } from 'react'
import { questItemAlertFor, questItemLogEntry } from '@shared/quests/questItemLog'
import { questCountKey } from '@shared/quests/questEvidence'
import { itemNeedOf } from '@shared/quests/questEpicKeep'
import {
  freshTail,
  lootItemEvent,
  NO_TAIL,
  questItemWarning,
  questNeedsInBatch,
  saleItemEvent,
  QUEST_ITEM_LIVE_MS,
  type QuestItemEvent,
  type QuestItemNeed,
  type TailMark
} from '@shared/quests/questLootWarn'
import { currentDefs, fireAppSignal } from '../alerts/player'
import { writeQuestItemLine } from './questItemLogStore'
import { logCharacterNow } from './questItemLogCharacter'
import { loadQuestData, questDataNow, type QuestTabData } from './questData'
import { needsFor, useNeedsInputs, type Needs } from './questNeedsNow'


let seq = 0

/** The need an event is judged by: a loot by the plan's, a sale, an offer or a destroy by the plan's and the ways not shown. */
const needOfEvent = (ev: QuestItemEvent, needs: Needs): QuestItemNeed | undefined => itemNeedOf(ev.item, ev.kind === 'looted' ? needs.plan : needs.sell, needs.epic, needs)

function warn(ev: QuestItemEvent, need: QuestItemNeed | undefined, needs: Needs): void {
  const w = questItemWarning(ev, need, { sinceExport: needs.sinceExport })
  if (w === null) return
  // The Alerts tab's switch is the warning's off switch: with no enabled alert, no line either.
  const alert = questItemAlertFor(currentDefs(), w.signal)
  if (alert === null) return
  const now = Date.now()
  writeQuestItemLine(questItemLogEntry(w, alert, now, seq++), logCharacterNow())
  fireAppSignal(w.signal, w.text, w.captures)
}

/** A moment waiting for the needs, with the time that makes it news. */
interface Pending {
  ev: QuestItemEvent
  ts: number
}

/** New rows of a list, each handed on once, read from where the last look stopped. */
function useFreshRows<T extends { ts: number }>(rows: readonly T[] | null, toEvent: (r: T) => QuestItemEvent | null, take: (p: Pending[]) => void): void {
  const mark = useRef<TailMark>(NO_TAIL)
  useEffect(() => {
    if (rows === null) return
    const next = freshTail(rows, mark.current, Date.now())
    mark.current = next.mark
    const news: Pending[] = []
    for (const r of next.fresh) {
      const ev = toEvent(r)
      if (ev !== null) news.push({ ev, ts: r.ts })
    }
    if (news.length) take(news)
  }, [rows, toEvent, take])
}

function QuestItemWatcher(): null {
  const { now, latest } = useNeedsInputs()
  const { loot, sales, stored } = now
  const [data, setData] = useState<QuestTabData | null>(questDataNow)
  const pending = useRef<Pending[]>([])
  // Stable for the component's life: the readers' effects must not re-run for it.
  const [take] = useState(() => (news: Pending[]): void => {
    pending.current.push(...news)
    const d = questDataNow()
    if (d === null) {
      // The first news of the session loads the data; the effect below hands the waiting moments on.
      void loadQuestData().then(setData, () => undefined)
      return
    }
    if (latest.current.stored === null) return
    const now = Date.now()
    const due = pending.current.filter((p) => now - p.ts <= QUEST_ITEM_LIVE_MS).map((p) => p.ev)
    pending.current = []
    const needs = needsFor(due.map((ev) => ev.item), d, latest.current)
    if (needs === null) return
    // the held count is read after the whole batch: each moment is told the count as it stood right after it
    const each = questNeedsInBatch(due, (ev) => needOfEvent(ev, needs), questCountKey)
    due.forEach((ev, i) => warn(ev, each[i], needs))
  })
  useFreshRows(loot, lootItemEvent, take)
  useFreshRows(sales, saleItemEvent, take)
  // The data landed, or the progress did: what waited for them is news still, if it is fresh. (The
  // data may have come from the Quests tab instead, so `take` reads it again rather than `data`.)
  useEffect(() => {
    if (stored !== null && pending.current.length) take([])
  }, [data, stored, take])
  useEffect(
    () =>
      window.eq.onQuestOffer((o) => {
        if (Date.now() - o.ts > QUEST_ITEM_LIVE_MS) return
        take([{ ev: { kind: 'offered', item: o.item, merchant: o.merchant }, ts: o.ts }])
      }),
    [take]
  )
  return null
}

export default function QuestItemWatcherRoot(): JSX.Element {
  return <QuestItemWatcher />
}
