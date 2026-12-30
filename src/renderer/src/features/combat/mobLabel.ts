// What a "Damage by mob" row is keyed by, what it is called, and how many mobs it can prove.
// Pure and node-tested: only types are imported.

import type { SourceKind, TimelineEvent } from '@shared/combat'

/** Unnamed defender fallback — kept visible rather than silently dropped. */
export const UNKNOWN_TARGET = 'unknown target'

/**
 * CASE FOLD (law 2 — names are dirty; key case-insensitively, display raw).
 *
 * EQ capitalizes an article-led mob name at SENTENCE START and leaves it lowercase
 * mid-sentence, so one spawn reaches the ring under two spellings:
 *   "A zol ghoul knight resisted your Smite!"          ← sentence-initial
 *   "You slash a zol ghoul knight for 118 points…"     ← mid-sentence, the TRUE name
 * Keying the panel by the raw string therefore split one mob into two rows — the reported
 * symptom being a phantom "0 · 0%" row holding a single resist.
 *
 * The engine now keeps an instance's display casing stable, and this fold is STILL required:
 * ring events are immutable once written, so a fight whose FIRST sighting of a mob is a
 * sentence-initial line (a pull that opens on a resist) has already stamped the capitalized
 * string into the ring before any mid-sentence line exists to correct it.
 *
 * The lowercase-INITIAL variant wins the label because that is the spawn's real name — the
 * capital is punctuation, not identity. A mob only ever seen capitalized keeps its capital
 * (proper names like "The Hand of Veeshan" are exactly that case), so the rule only ever
 * relabels a row once BOTH spellings have been seen.
 */
function startsLower(name: string): boolean {
  const c = name.charAt(0)
  return c !== '' && c === c.toLowerCase() && c !== c.toUpperCase()
}

/** The display name for a row that has now been seen as both `shown` and `next`. */
function preferredLabel(shown: string, next: string): string {
  if (shown === next) return shown
  return !startsLower(shown) && startsLower(next) ? next : shown
}

/** The world model's number for a later mob of a name: `a gnoll (190)`. */
const MOB_NUMBER = / \(\d+\)$/

/**
 * MOBS OF ONE NAME SHARE A ROW. The log names a mob and never says which one, so the engine books
 * every line on the oldest living mob of that name: of four gnolls ticking at once the first showed
 * nearly every tick and the last showed one (a player's report, 2026-12-30). The sum is known, the
 * split is not, so only the sum is shown.
 */
export function mobKey(target: string): string {
  return target.toLowerCase().replace(MOB_NUMBER, '')
}

/** The engine gives a mob unseen this long a new number, with no death (`encounter.rs PRESENCE_GONE_MS`). */
const UNSEEN_MS = 20_000

/** Whose landed hits the engine always books on a tracked mob. */
const TRACKED_KINDS: ReadonlySet<SourceKind> = new Set<SourceKind>(['you', 'pet', 'member'])

/** One capitalized word: a player, or a named mob. The log cannot tell which (`names.rs is_player_shaped_name`). */
const ONE_NAME = /^[A-Z][A-Za-z`']*$/

/**
 * WHAT ONE ROW IS CALLED, AND HOW MANY MOBS IT CAN PROVE. The engine's numbered labels are not that count:
 *   - A miss, a resist or a stranger's hit on a mob the engine does not follow yet prints the bare name,
 *     and the mob gets its number a moment later. A bare name is a mob of its own only once a hit of
 *     yours, your pet's or a group member's landed on it.
 *   - A mob nobody saw for 20 s gets a new number without having died. A new number is another mob only
 *     when it comes sooner than that after the last hit: then the earlier one had died, or both were up.
 *   - A player can be a target too (a duel, a charm), and is never counted twice.
 * So the count can be low (a real second mob after a 20 s lull) and never high.
 */
export class MobLabel {
  private readonly seen = new Set<string>()
  private readonly tracked = new Set<string>()
  private name = ''
  private proven = 0
  private lastT = 0

  add(e: TimelineEvent): void {
    const target = e.target ?? UNKNOWN_TARGET
    const label = target.toLowerCase()
    this.seen.add(label)
    this.name = this.name === '' ? target : preferredLabel(this.name, target)
    const landed = e.outcome !== 'miss' && e.outcome !== 'resist'
    if (!MOB_NUMBER.test(target) && !(landed && TRACKED_KINDS.has(e.kind))) return
    if (!this.tracked.has(label)) {
      this.tracked.add(label)
      if (this.proven === 0 || e.t - this.lastT < UNSEEN_MS) this.proven += 1
    }
    this.lastT = Math.max(this.lastT, e.t)
  }

  get count(): number {
    return ONE_NAME.test(this.bare) ? 1 : Math.max(1, this.proven)
  }

  get text(): string {
    if (this.count > 1) return `${this.bare} x${this.count}`
    return this.seen.size > 1 || ONE_NAME.test(this.bare) ? this.bare : this.name
  }

  private get bare(): string {
    return this.name.replace(MOB_NUMBER, '')
  }
}
