// shared/gapLevels.ts — a mob page's stated level against the player's /cons (owner, 2026-12-23: "if we have new
// verifiable data that contradicts the wiki even an empty field may need an update"; "We should call it out"; and
// the caution: "a Skelton can have a wide veriety of levels depending on the zone ans area").
//
// Cons INSIDE the page's range contradict nothing: a page saying 1-20 is not wrong because the player met 8-10.
// A common mob's page is only ever WIDENED: the ones the player never met stay in it. A named NPC is one creature,
// so cons far from the page's level replace it; a level next to it widens it. A level written any other way than
// `12` or `8-12` (`~12`, `12?`, two zones' ranges) is somebody's careful wording: nothing is offered against it.

export interface LevelRange {
  min: number
  max: number
}

/** How far the player's cons go against a stated level (gapLevelUpdates.ts `levelSay`): one creature conned often
 *  enough replaces it, a common mob only widens it. Never read off the page's own name: the wiki writes common mobs
 *  in capitals with no article (`Scourgetail Scorpion`), which looks named (review, 2026-12-23). */
export type LevelSay = 'replace' | 'widen'

/** `12`, `8-12`, `8 - 12`, `8 ~ 12`; undefined for anything else. */
export function parseLevel(text: string): LevelRange | undefined {
  const m = /^(\d{1,3})(?:\s*[-~–]\s*(\d{1,3}))?$/.exec(text.trim())
  if (m === null) return undefined
  const a = Number(m[1])
  const b = m[2] === undefined ? a : Number(m[2])
  return { min: Math.min(a, b), max: Math.max(a, b) }
}

/** `23` or `23-25`, as the wiki writes a range (unspaced, four times in five). */
export const levelText = (u: LevelRange): string => (u.min === u.max ? String(u.min) : `${String(u.min)}-${String(u.max)}`)

/** What the page should say given the player's levels; undefined when they fit what it says. */
export function correctedLevel(page: LevelRange, mine: LevelRange, named: boolean): LevelRange | undefined {
  if (mine.min >= page.min && mine.max <= page.max) return undefined
  const apart = mine.min > page.max + 1 || mine.max < page.min - 1
  if (named && apart) return { min: mine.min, max: mine.max }
  return { min: Math.min(page.min, mine.min), max: Math.max(page.max, mine.max) }
}

/** The draft's level against the page's: `offer` is what to put there, absent when the page already covers it; undefined when either is worded in a way that cannot be compared. Widened unless told to replace. */
export function levelOffer(page: string, mine: string, say: LevelSay | undefined): { offer?: string } | undefined {
  const theirs = parseLevel(page)
  const ours = parseLevel(mine)
  if (theirs === undefined || ours === undefined) return undefined
  const better = correctedLevel(theirs, ours, say === 'replace')
  return better === undefined ? {} : { offer: levelText(better) }
}
