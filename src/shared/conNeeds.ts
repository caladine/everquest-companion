// shared/conNeeds.ts — "NEEDED FROM THIS MOB" on the con card (2026-12-22 user-asks scan, candidate 6:
// "the quest, Sky, epic and wish-list items this mob drops that you still need"; owner, 2026-12-22: "Queue it
// all and do it all"). Pure: the join of a mob's drop names with what the player's plans still need, the
// check main runs on what the app window sends (it crosses a process boundary), and the card's words.
//
// WHERE THE NEEDS COME FROM is the app window's own derivations, never a second copy: the Quests tab plan's
// and the epic keep list's (`questLootWarn.ts` / `questEpicKeep.ts itemNeedOf`, the quest item warning's),
// the wish list (Gear's), and in the Plane of Sky the Sky tab's Targets model (`skyTargets`). The drops are
// the con row's mob knowledge through `mobDropNames(splitMobDrops(...))`, the one drops fold.
//
// EASY BY DEFAULT (RULES.md rule 22): one line, only when something is needed; the rest behind a hover.

/** Why a drop is wanted. One word each on the card. */
export type ConCardNeedWhy = 'quest' | 'epic' | 'sky' | 'wish'

export interface ConCardNeed {
  /** the drop's name as the mob's data writes it */
  item: string
  why: ConCardNeedWhy
  /** the quest (or epic, or Sky quest) it is for, the first one; absent for the wish list */
  for?: string
  /** how many more quests than `for` take it */
  more?: number
  /** held and needed, when the plan counts it */
  have?: number
  need?: number
}

/** What the app window sends main for one con. */
export interface ConCardNeedsMsg {
  /** the con card's queue id (`mobKey` of the conned name) */
  id: string
  needs: ConCardNeed[]
}

/** At most this many drops ride a card: a card is read in seconds. */
export const CON_NEEDS_MAX = 12
const MAX_TEXT = 120
const WHYS: ReadonlySet<string> = new Set<ConCardNeedWhy>(['quest', 'epic', 'sky', 'wish'])
/** The order the line names them in: a plan's quest step first, the wish list last. */
export const WHY_ORDER: Readonly<Record<ConCardNeedWhy, number>> = { quest: 0, epic: 1, sky: 2, wish: 3 }

/** One plan's need of an item, as the join asks it. Undefined: not needed. */
export interface ConNeedLookups {
  /** the Quests plan or the epic keep list (`itemNeedOf`): only while fewer are held than needed */
  quest?: (item: string) => { need: number; have: number; quests: readonly string[]; from?: string } | undefined
  /** the Sky quests still wanting it, by name */
  sky?: (item: string) => readonly string[] | undefined
  /** on the wish list */
  wish?: (item: string) => boolean
}

const count = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 9999) : undefined)

/** A drop's reasons, first found wins: the plan's count, then Sky, then the wish list. The zone's "Needed here"
 *  (shared/zoneNeeds.ts) asks the same of every drop in the zone. */
export function dropNeed(item: string, look: ConNeedLookups): ConCardNeed | undefined {
  const q = look.quest?.(item)
  if (q !== undefined && q.have < q.need) {
    const out: ConCardNeed = { item, why: q.from === 'epic' ? 'epic' : 'quest', have: q.have, need: q.need }
    if (q.quests.length > 0) out.for = q.quests[0]
    if (q.quests.length > 1) out.more = q.quests.length - 1
    return out
  }
  const sky = look.sky?.(item)
  if (sky !== undefined && sky.length > 0) {
    const out: ConCardNeed = { item, why: 'sky', for: sky[0] }
    if (sky.length > 1) out.more = sky.length - 1
    return out
  }
  return look.wish?.(item) === true ? { item, why: 'wish' } : undefined
}

/** The mob's drops that a plan still needs, each once (first spelling), plan order: quest, epic, Sky, wish. */
export function conCardNeeds(drops: readonly string[], look: ConNeedLookups): ConCardNeed[] {
  const seen = new Set<string>()
  const out: ConCardNeed[] = []
  for (const item of drops) {
    const k = item.trim().toLowerCase()
    if (k === '' || seen.has(k)) continue
    seen.add(k)
    const n = dropNeed(item.trim(), look)
    if (n !== undefined) out.push(n)
  }
  return out.sort((a, b) => WHY_ORDER[a.why] - WHY_ORDER[b.why]).slice(0, CON_NEEDS_MAX)
}

const text = (s: unknown): string | undefined => (typeof s === 'string' && s.trim() !== '' ? s.trim().slice(0, MAX_TEXT) : undefined)

/** One row of what the app window sent, checked; undefined when it is not one. */
function readNeed(raw: unknown): ConCardNeed | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const r = raw as Record<string, unknown>
  const item = text(r.item)
  if (item === undefined || typeof r.why !== 'string' || !WHYS.has(r.why)) return undefined
  const n: ConCardNeed = { item, why: r.why as ConCardNeedWhy }
  const f = text(r.for)
  if (f !== undefined) n.for = f
  const more = count(r.more)
  if (more !== undefined && more > 0) n.more = more
  const have = count(r.have)
  const need = count(r.need)
  if (have !== undefined && need !== undefined) {
    n.have = have
    n.need = need
  }
  return n
}

/** What the app window sent, checked: null when it is not one; bad rows dropped, the list capped. */
export function readConCardNeeds(input: unknown): ConCardNeedsMsg | null {
  if (typeof input !== 'object' || input === null) return null
  const o = input as { id?: unknown; needs?: unknown }
  const id = text(o.id)
  if (id === undefined || !Array.isArray(o.needs)) return null
  const needs: ConCardNeed[] = []
  for (const raw of o.needs.slice(0, CON_NEEDS_MAX)) {
    const n = readNeed(raw)
    if (n !== undefined) needs.push(n)
  }
  return { id, needs }
}

/** The word in brackets after an item on the line. */
export const CON_NEED_WORD: Readonly<Record<ConCardNeedWhy, string>> = { quest: 'quest', epic: 'epic', sky: 'Sky', wish: 'wish list' }

/** The card's one line: "Needed: Bat Wing (quest) +2 more". Empty for no needs. */
export function conNeedsLine(needs: readonly ConCardNeed[]): string {
  const first = needs[0]
  if (first === undefined) return ''
  const rest = needs.length > 1 ? ` +${String(needs.length - 1)} more` : ''
  return `Needed: ${first.item} (${CON_NEED_WORD[first.why]})${rest}`
}

/** One detail line per need, for the hover: "Bat Wing · 1 of 4 · for Bat Quest and 1 more". */
export function conNeedDetail(n: ConCardNeed): string {
  const parts = [n.item]
  if (n.have !== undefined && n.need !== undefined) parts.push(`${String(n.have)} of ${String(n.need)}`)
  if (n.for !== undefined) {
    const more = n.more !== undefined && n.more > 0 ? ` and ${String(n.more)} more` : ''
    parts.push(`for ${n.for}${more}${n.why === 'epic' ? ' (epic)' : n.why === 'sky' ? ' (Sky)' : ''}`)
  } else parts.push(CON_NEED_WORD[n.why])
  return parts.join(' · ')
}

/** How long a sent answer waits for its card (the card may open after it: arrival order is not fixed). */
export const CON_NEEDS_FRESH_MS = 2 * 60_000

/** The card to send: the payload with the needs that belong to it attached, or as it was. */
export function withConNeeds<T extends { id: string }>(payload: T, stored: { msg: ConCardNeedsMsg; at: number } | undefined, now: number): T & { needs?: ConCardNeed[] } {
  if (stored?.msg.id !== payload.id || now - stored.at > CON_NEEDS_FRESH_MS) return payload
  if (stored.msg.needs.length === 0) {
    const { needs: _drop, ...rest } = payload as T & { needs?: ConCardNeed[] }
    void _drop
    return rest as T
  }
  return { ...payload, needs: stored.msg.needs }
}
