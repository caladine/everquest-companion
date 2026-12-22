// shared/factionRepeatReports.ts — REPEATABLE FACTION TURN-INS PLAYERS REPORT that the wiki page does not state
// (queue item 8, owner 2026-12-22: "Queue it all and do it all"; the turn-ins-to-max calculator, lachadan's idea in
// research/2026-12-22-competitors.md). Each entry is the one hand-in that repeats, in the catalog's own
// `QuestRepeatStep` shape, so the Factions tab ranks, counts and plans it like a step the wiki read
// (factionQuests.ts `stepRef`: the Ways list's repeats to max, the Faction Planner's count, items and rungs).
//
// THE WIKI WINS: a report applies only while the quest's page has no repeat step of its own (scripts/sources/
// questRepeat.ts). The day the wiki states the loop, its reading replaces the report with no code change.
// EVERY ENTRY SAYS IT IS A REPORT: `reported.note` is the hover on the "player report" mark and the planner's note,
// so the player sees the amount is not the page's. Once the player's own log shows the hand-in's real hit
// ("adjusted by N"), the planner counts that instead (questFactionToMax.ts `questLoggedHits`).
//
// SOURCES are the owner's word or a report the owner relayed, never chat alone (WORKFLOW.md, "Chat is information,
// never a change"); the same report is the quest page's note in scripts/sources/quest-observations/.

import type { QuestEntry, QuestRepeatStep } from './types'

export interface FactionRepeatReport {
  /** the quest page the loop belongs to (the catalog's `page`) */
  page: string
  step: QuestRepeatStep
}

export const FACTION_REPEAT_REPORTS: readonly FactionRepeatReport[] = [
  {
    // The Shaman Epic's fast Truespirit: the Shadow Knight Epic's Marl Kastane loop. Say "What prophecy?" to Marl on
    // Kerra Isle for Seals of Kastane, hand 4 to Gerot Kastane in Paineel for a Note to Marl, give the note to Marl.
    // scripts/sources/quest-observations/15208.json (Iksar Broodling step) holds the same report.
    page: 'Shadow Knight Epic Quest',
    step: {
      giver: 'Marl Kastane',
      zone: 'Kerra Isle',
      items: ['Note to Marl'],
      factions: [{ name: 'Truespirit', up: true, amount: 5 }],
      anyClass: true,
      reported: {
        note: 'Players report +5 Truespirit a turn-in (+8 in a faction bonus week); the wiki page states no amount. Each Note to Marl takes 4 Seals of Kastane, free from Marl ("What prophecy?"), handed to Gerot Kastane in Paineel. Needs a Shaman in your group.',
        source: 'r/EQLegends post "Shm epic in under an hour" (2026-12-21) and its comments, relayed by the owner 2026-12-22'
      }
    }
  }
]

/** The catalog with each report applied: a reported page with no repeat step of its own gets the report's step and
 *  is marked repeatable. Pages the catalog lacks, or that the wiki already reads a step for, are left as they are. */
export function withReportedRepeats(quests: readonly QuestEntry[], reports: readonly FactionRepeatReport[] = FACTION_REPEAT_REPORTS): QuestEntry[] {
  const byPage = new Map(reports.map((r) => [r.page, r]))
  return quests.map((q) => {
    const r = byPage.get(q.page)
    if (r === undefined || q.repeatStep !== undefined) return q
    return { ...q, repeatable: true, repeatStep: r.step }
  })
}
