// shared/quests/questTrials.ts — the "Trials of Cabilis" tag (Malkil, relayed by the owner, 2026-12-18: "tagged as
// 'Trials of Cabilis', similar to how certain quests are tagged as 'Epic quests'"): the Iksar class trials of Cabilis,
// one per class, each ending in the class's trial weapon or cap. The wiki has no category for them, so the list is
// curated here, keyed by the quest's wiki page, with the trial's last reward as the tester named it (the wiki item's
// spelling where the two differ: "Demi-Lich Skullcap" is the wiki's Demi Lich Skullcap).
//
// CURRENTLY UNKNOWN ("include the steps that are known and mark any further steps as 'Currently Unknown'"): a trial
// whose steps yield no copy of its last reward ends in a "Currently Unknown" note naming what the wiki gives no steps
// for. Read from the data, never stored: the rewards the page lists after the last one a step yields, up to the trial's
// reward; or the trial's reward alone when the page never names it. A page that links the reward outside its reward
// list while no step yields it says nothing: its steps may be there and unread (the Beastlord page before its review
// read 4 of its 45 steps), and "the wiki does not give" would be false. A wiki edit that adds the steps retires the note
// on the next quest pack. Pure; relative imports only.

import type { ClassAbbr } from '../classCombo'
import type { QuestEntry } from '../types'
import type { QuestDetail } from './types'

/** The tag's words: the list's chip, a row's label and the quest page's chip. */
export const CABILIS_TRIALS_LABEL = 'Trials of Cabilis'
/** One trial's label on a row or a quest page. */
export const CABILIS_TRIAL_LABEL = 'Trial of Cabilis'
/** The note's title after a trial's known steps. */
export const CURRENTLY_UNKNOWN = 'Currently Unknown'

export interface CabilisTrial {
  /** the quest's wiki page (`QuestEntry.page`) */
  page: string
  cls: ClassAbbr
  /** the trial's last reward, the wiki item's name */
  reward: string
}

/** The six trials, by class (Malkil's list, 2026-12-18), each on the wiki page that holds its steps. */
export const CABILIS_TRIALS: readonly CabilisTrial[] = [
  { page: 'Warrior Pike Quests', cls: 'WAR', reward: 'Pride of the Legion' },
  { page: "Crusader's Tests", cls: 'SHD', reward: 'Greenmist' },
  { page: 'Monk Shackle Quests', cls: 'MNK', reward: 'Whistling Fists' },
  { page: 'Shaman Skull Quests', cls: 'SHM', reward: 'Skyiron Cudgel of the Ancients' },
  { page: 'Necromancer Skullcap Quests', cls: 'NEC', reward: 'Demi Lich Skullcap' },
  { page: 'Claw of the Spiritual Elder Quest', cls: 'BST', reward: 'Claw of the Spiritual Elder' }
]

const BY_PAGE: ReadonlyMap<string, CabilisTrial> = new Map(CABILIS_TRIALS.map((t) => [t.page, t]))

/** The trial a quest page is, or undefined. */
export function cabilisTrialOf(page: string): CabilisTrial | undefined {
  return BY_PAGE.get(page)
}

/** Is the quest one of the Trials of Cabilis? */
export function isCabilisTrial(q: Pick<QuestEntry, 'page'>): boolean {
  return BY_PAGE.has(q.page)
}

const nameKey = (s: string): string => s.trim().toLowerCase()

export interface CabilisTrialUnknown {
  /** the trial's last reward */
  reward: string
  /** what the wiki gives no steps for, in the page's order, the trial's reward last */
  rewards: string[]
  /** the note's sentence */
  text: string
}

/** "A", "A and B", "A, B and C". */
function andList(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * The "Currently Unknown" end of a trial: what the wiki gives no steps for yet, or undefined when a step yields the
 * trial's reward (or the quest is no trial). Steps are the detail's; rewards the catalog's, in the page's order.
 */
export function cabilisTrialUnknown(q: Pick<QuestEntry, 'page' | 'rewards' | 'requiredItems'>, detail: Pick<QuestDetail, 'steps'> | undefined): CabilisTrialUnknown | undefined {
  const trial = cabilisTrialOf(q.page)
  if (trial === undefined) return undefined
  const yielded = new Set((detail?.steps ?? []).flatMap((s) => s.receives ?? []).map(nameKey))
  const goal = nameKey(trial.reward)
  if (yielded.has(goal)) return undefined
  const rewards = (q.rewards ?? []).map((r) => r.name)
  const at = rewards.findIndex((n) => nameKey(n) === goal)
  if (at < 0 && (q.requiredItems ?? []).some((n) => nameKey(n) === goal)) return undefined
  let rewardsLeft = [trial.reward]
  if (at >= 0) {
    let last = -1
    rewards.forEach((n, i) => {
      if (i < at && yielded.has(nameKey(n))) last = i
    })
    rewardsLeft = rewards.slice(last + 1, at + 1)
  }
  const text = `The wiki does not give the steps for ${andList(rewardsLeft)} yet. The steps above are the ones it gives.`
  return { reward: trial.reward, rewards: rewardsLeft, text }
}
