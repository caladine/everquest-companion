// cleanup/rows.ts — THE CLEANUP LIST (fork #59): one row per decision over everything held loose, and the same answer for
// any one item asked about ("Can I dump this?"), held or not. Gear is one decision an item, whatever its copies: the best
// copy is judged and its spares follow it. An item stands in for a worse one only while it stays itself, so the gear is
// judged again until nothing safe leans on something else that is safe. Pure.

import { ITEM_MERGE_MAX_TIER, expToNextTier } from '../itemStats'
import { priceEach } from '../itemPrice'
import { sourceItemKey } from '../itemSources'
import { finish, type Steps } from '../steps'
import { MOTE_GRADES } from '../moteCalc'
import { rankedAttributes } from './beaten'
import { copyOf, DEPOT, isLoose, SOCKET, standIns, type Copy } from './copies'
import { fxHolders, type FxSource } from './effects'
import { lookGem, type GemFindings } from './gems'
import { decide, guarded, look, type Findings, type Judge } from './judge'
import { pieceVerdict } from './pieces'
import { nameAt } from './purpose'
import { groupOf, reasonOf, whyWords, type CheckHeading, type CleanAct, type CleanGroup, type Verdict } from './reasons'
import type { CleanupHeld, CleanupPiece, CleanupWorld } from './types'

export type RowKind = 'gear' | 'item' | 'gem' | 'piece'

/** What the proof is drawn from, whichever kind the row is. */
export interface RowFacts {
  copies: readonly Copy[]
  look?: Findings
  gem?: GemFindings
  piece?: CleanupPiece
  /** an Upgrade row: what the spares add, of what the next level takes, and the largest mote that only raises them */
  merge?: { points: number; of: number; mote?: string }
}

export interface CleanRow {
  id: string
  kind: RowKind
  /** as the row says it: with its ` +N` when it is one copy */
  name: string
  /** what Keep and Copy take: every ` +N` of it */
  base: string
  /** the held names behind it, for the item card and the icon */
  item: string
  verdict: Verdict
  group: CleanGroup
  act: CleanAct
  heading?: CheckHeading
  why: string
  /** how many, over every stack and place the row covers */
  count: number
  /** the copies' levels when it covers more than one: "+4 +0" */
  levels?: string
  /** the slots it frees in each place */
  lanes: ReadonlyMap<string, number>
  /** what a merchant pays for one, in copper; absent when not known */
  price?: number
  held: boolean
  /** what the Show only filter reads */
  tags: { quest: boolean; trade: boolean; none: boolean }
  facts: RowFacts
}

/** A merchant's price for one, in copper: what the log saw one pay, else the wiki's, else the item's own `Value:` line. */
export function priceOf(world: CleanupWorld, copy: Copy): number | undefined {
  const p = copy.held?.prices
  const plat = p === undefined ? null : (priceEach(p, 'vendor') ?? priceEach(p, 'wiki'))
  if (plat !== null) return Math.round(plat * 1000)
  const f = world.factsOf(copy.held?.item ?? copy.base)
  const wiki = f?.merchantValue
  if (wiki !== undefined && wiki > 0) return wiki
  return f?.cleanup?.value
}

/** Sell with a known price, Destroy only when it is known not to sell, else either. */
function safeAct(world: CleanupWorld, copy: Copy, price: number | undefined): CleanAct {
  const f = world.factsOf(copy.held?.item ?? copy.base)
  if (price !== undefined) return f?.cleanup?.noTrade === true ? 'either' : 'sell'
  return f?.merchantValue === 0 ? 'destroy' : 'either'
}

interface RowSeed {
  id: string
  kind: RowKind
  verdict: Verdict
  copies: readonly Copy[]
  lanes: ReadonlyMap<string, number>
  facts: Omit<RowFacts, 'copies'>
}

const PLAIN_TAGS = { quest: false, trade: false, none: false }

function tagsOf(s: RowSeed): CleanRow['tags'] {
  const found = s.facts.look
  if (found === undefined) return PLAIN_TAGS
  const has = (kind: 'quest' | 'recipe'): boolean => found.purposes.some((p) => p.kind === kind)
  return { quest: has('quest'), trade: has('recipe'), none: found.purposes.length === 0 && s.kind === 'item' }
}

const GEM_WORD = { Ornament: ' (Ornamentation)', Exaltation: ' (Exaltation)' } as const

/** "+7 +0 x3": the copies' levels, whatever places they lie in. */
function levelWords(copies: readonly Copy[]): string {
  const at = new Map<number, number>()
  for (const c of copies) at.set(c.plus, (at.get(c.plus) ?? 0) + c.count)
  return [...at].map(([plus, n]) => `+${String(plus)}${n > 1 ? ` x${String(n)}` : ''}`).join(' ')
}

/** The reason in words; an exaltation to save also says whether the item is high enough for it. */
function whyOf(v: Verdict, top: Copy): string {
  const at = v.code === 'save' ? (v.n ?? 0) : null
  return at === null ? whyWords(v) : `${whyWords(v)}, ${top.plus >= at ? 'ready now' : `needs +${String(at)}`}`
}

function rowOf(world: CleanupWorld, s: RowSeed): CleanRow {
  const [top] = s.copies
  const many = s.copies.length > 1
  const price = s.kind === 'gem' ? undefined : priceOf(world, top)
  const reason = reasonOf(s.verdict.code)
  const group = groupOf(s.verdict)
  const { held } = top
  const base = held?.gem === undefined ? top.base : `${top.base}${GEM_WORD[held.gem]}`
  return {
    id: s.id,
    kind: s.kind,
    name: many ? top.base : (held?.name ?? top.base),
    base,
    item: held?.item ?? top.base,
    verdict: s.verdict,
    group,
    act: reason.act ?? safeAct(world, top, price),
    ...(reason.heading === undefined ? {} : { heading: reason.heading }),
    why: whyOf(s.verdict, top),
    count: s.copies.reduce((n, c) => n + c.count, 0),
    ...(many ? { levels: levelWords(s.copies) } : {}),
    lanes: s.lanes,
    ...(price === undefined ? {} : { price }),
    held: held !== undefined,
    tags: tagsOf(s),
    facts: { ...s.facts, copies: s.copies }
  }
}

const stacksOf = (h: CleanupHeld | undefined): number => Math.max(1, h?.stacks.length ?? 1)

/** Slots by place, over some loose copies. */
function lanesOf(copies: readonly Copy[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const c of copies) if (c.held !== undefined && isLoose(c.held.lane)) out.set(c.held.lane, (out.get(c.held.lane) ?? 0) + stacksOf(c.held))
  return out
}

/** The best copy first: the worn one, then the highest. */
const best = (a: Copy, b: Copy): number => Number(b.worn) - Number(a.worn) || b.plus - a.plus

/** The reasons an item stays as gear, so a spare of it can be merged in; a quest item is not raised with its spares. */
const STAYS_AS_GEAR = new Set(['worn', 'locked', 'loadout', 'wished', 'sheet', 'savedList', 'resistSet', 'classGear'])

/** What the spares of a staying item come to. */
function sparesVerdict(world: CleanupWorld, top: Copy, spares: number): Verdict {
  if (top.plus > ITEM_MERGE_MAX_TIER) return { code: 'toppedOut', n: spares, x: String(top.plus) }
  if (world.gearOf(top.base)?.notUpgradeable === true) return { code: 'noMerge', n: spares }
  return { code: 'spares', n: spares, x: String(top.plus) }
}

/** What the spares are worth against the next level (`expToNextTier`), and the motes that only raise the lower copy. */
function mergeFacts(copies: readonly Copy[]): RowFacts['merge'] {
  const [top] = copies
  const points = copies.reduce((n, c, i) => n + 2 ** Math.min(c.plus, ITEM_MERGE_MAX_TIER) * (c.count - (i === 0 ? 1 : 0)), 0)
  const mote = top.plus > 0 ? MOTE_GRADES[Math.min(top.plus, MOTE_GRADES.length) - 1] : undefined
  return { points, of: expToNextTier(top.plus) ?? 2 ** (ITEM_MERGE_MAX_TIER - 1), ...(mote === undefined ? {} : { mote }) }
}

/** The spare copies: every copy but what stays (the best one, and the second when two are worn or used). */
function spareCopies(world: CleanupWorld, copies: readonly Copy[]): { spares: Copy[]; n: number } {
  const stay = world.wornTwice.has(copies[0].key) || copies.reduce((n, c) => n + (c.worn ? c.count : 0), 0) > 1 ? 2 : 1
  const n = copies.reduce((a, c) => a + c.count, 0) - stay
  let left = stay
  const spares: Copy[] = []
  for (const c of copies) {
    const kept = Math.min(left, c.count)
    left -= kept
    if (c.count > kept && !c.worn) spares.push(c)
  }
  return { spares, n }
}

interface Ground {
  world: CleanupWorld
  judge: Judge
  /** the loose and worn copies of each item, best first, by key */
  groups: ReadonlyMap<string, readonly Copy[]>
  depot: ReadonlySet<string>
}

function groupsOf(copies: readonly Copy[]): Map<string, Copy[]> {
  const out = new Map<string, Copy[]>()
  for (const c of copies) {
    if (c.held === undefined || c.held.gem !== undefined || (!c.worn && !isLoose(c.held.lane))) continue
    const list = out.get(c.key)
    if (list === undefined) out.set(c.key, [c])
    else list.push(c)
  }
  for (const list of out.values()) list.sort(best)
  return out
}

function gemSources(world: CleanupWorld, copies: readonly Copy[]): FxSource[] {
  const out: FxSource[] = []
  for (const c of copies) {
    const { held, row } = c
    if (held === undefined || row === undefined || held.gem === 'Ornament') continue
    if (held.gem === 'Exaltation') out.push({ id: c.id, name: nameAt(c), row, ...(held.lane === SOCKET ? {} : { loose: true as const }) })
    else if (c.worn || (isLoose(held.lane) && world.kept(c.base))) out.push({ id: c.id, name: nameAt(c), row })
  }
  return out
}

function groundOf(world: CleanupWorld): Ground {
  const copies = world.held.map((h) => copyOf(world, h.item, h))
  const classes = [...world.classes, ...world.rules.classes.filter((c) => !world.classes.includes(c))]
  const judge: Judge = {
    world,
    classes,
    heldKeys: new Set(copies.filter((c) => c.held?.gem === undefined).map((c) => c.key)),
    beaten: { stand: standIns(world, copies.filter((c) => c.held?.gem === undefined)), leaving: new Set(), classes, deity: world.deity, ranked: rankedAttributes(classes, world.setups) },
    holders: fxHolders(gemSources(world, copies), classes, world.deity),
    memo: new Map()
  }
  return { world, judge, groups: groupsOf(copies), depot: new Set(copies.filter((c) => c.held?.lane === DEPOT).map((c) => c.key)) }
}

/** An item's gear answer, spares and all: what its best copy comes to. */
interface GearCall {
  copies: readonly Copy[]
  found: Findings
  verdict: Verdict
}

const goes = (v: Verdict): boolean => groupOf(v) === 'safe' || v.code === 'save'

function callGear(copies: readonly Copy[], j: Judge): GearCall {
  const found = look(copies[0], j)
  const verdict = decide(found, j, copies[0].plus)
  // a loadout may wear a lower copy than the best one
  const label = copies.flatMap((c) => c.held?.loadouts ?? [])[0]?.label
  return { copies, found, verdict: label === undefined || groupOf(verdict) === 'use' ? verdict : { code: 'loadout', x: label } }
}

/**
 * Every item of gear judged, then what goes judged again with nothing that goes standing in for it, until all agree: a
 * belt is never called worse than one that is itself on the way out. A breath after each item, as in `cleanupSteps`.
 */
function* settleGear(g: Ground): Steps<Map<string, GearCall>> {
  const calls = new Map<string, GearCall>()
  for (const [key, copies] of g.groups) {
    if (copies[0].row === undefined || g.world.piece(copies[0].base) !== undefined) continue
    calls.set(key, callGear(copies, g.judge))
    yield
  }
  for (;;) {
    const out = [...calls].filter(([, c]) => goes(c.verdict))
    const leaving = new Set(out.flatMap(([, c]) => c.copies.map((x) => x.id)))
    g.judge = { ...g.judge, memo: new Map(), beaten: { ...g.judge.beaten, leaving } }
    let changed = false
    for (const [key, c] of out) {
      const next = callGear(c.copies, g.judge)
      calls.set(key, next)
      changed ||= !goes(next.verdict)
      yield
    }
    if (!changed) return calls
  }
}

function gearRows(world: CleanupWorld, call: GearCall): CleanRow[] {
  const { copies, found, verdict } = call
  const [top] = copies
  const seed = (c: Copy, v: Verdict): RowSeed => ({ id: c.id, kind: 'gear', verdict: v, copies: [c], lanes: lanesOf([c]), facts: { look: found } })
  if (groupOf(verdict) !== 'use') {
    const loose = copies.filter((c) => !c.worn)
    if (verdict.code === 'save') return loose.map((c, i) => rowOf(world, seed(c, i === 0 ? verdict : { code: 'twin' })))
    return loose.map((c) => rowOf(world, seed(c, verdict)))
  }
  const { spares, n } = spareCopies(world, copies)
  const merges = STAYS_AS_GEAR.has(verdict.code) && spares.length > 0
  const wear = world.sheetUse.get(top.id)
  const kept = copies.filter((c) => !c.worn && (!merges || c === top)).map((c) => rowOf(world, seed(c, c === top ? (wear?.code === 'wear' && verdict.code === 'sheet' ? wear : verdict) : { code: 'spareUse' })))
  if (!merges) return kept
  return [...kept, rowOf(world, { id: `up|${top.key}`, kind: 'gear', verdict: sparesVerdict(world, top, n), copies, lanes: lanesOf(spares), facts: { look: found, merge: mergeFacts(copies) } })]
}

/** A stackable or a loose item in one place: its answer, and the space its stacks or the depot would free. */
function itemRow(g: Ground, copy: Copy): CleanRow {
  const found = look(copy, g.judge)
  const v = decide(found, g.judge, copy.plus)
  const facts = { look: found }
  const seed: RowSeed = { id: copy.id, kind: 'item', verdict: v, copies: [copy], lanes: lanesOf([copy]), facts }
  const { held } = copy
  if (held === undefined || groupOf(v) !== 'use' || v.code === 'kept') return rowOf(g.world, seed)
  if (held.lane !== DEPOT && found.purposes.some((p) => p.kind === 'recipe') && g.depot.has(copy.key)) return rowOf(g.world, { ...seed, verdict: { code: 'depot' } })
  const { merge } = held
  if (merge === undefined) return rowOf(g.world, seed)
  return rowOf(g.world, { ...seed, verdict: { code: 'stacks', n: merge.stacks, x: String(merge.fewest) }, lanes: new Map([[held.lane, merge.stacks - merge.fewest]]) })
}

function pieceRows(g: Ground, copies: readonly Copy[], piece: CleanupPiece): CleanRow[] {
  const { world, judge } = g
  const loose: { copy: Copy; found: Findings }[] = []
  const out: CleanRow[] = []
  for (const copy of copies) {
    if (copy.worn) continue
    const found = look(copy, judge)
    // a sheet that would wear it is no reason to leave it out of the book: Best in slot counts a collected piece as held
    const stay = found.held ?? (piece.inBook === 'no' ? undefined : (found.sheet ?? found.rule))
    if (stay !== undefined) out.push(rowOf(world, { id: copy.id, kind: 'piece', verdict: stay, copies: [copy], lanes: lanesOf([copy]), facts: { look: found, piece } }))
    else loose.push({ copy, found })
  }
  if (loose.length === 0) return out
  const all = loose.map((l) => l.copy)
  const verdict = pieceVerdict(piece, all.reduce((n, c) => n + c.count, 0))
  if (verdict.code === 'collect' || verdict.code === 'mergeCollect') return [...out, rowOf(world, { id: `piece|${all[0].key}`, kind: 'piece', verdict, copies: all, lanes: lanesOf(all), facts: { look: loose[0].found, piece } })]
  return [...out, ...loose.map(({ copy, found }) => rowOf(world, { id: copy.id, kind: 'piece', verdict: cappedVerdict(verdict, found, judge), copies: [copy], lanes: lanesOf([copy]), facts: { look: found, piece } }))]
}

/** A copy of a piece the book has at its highest: safe, unless its exaltation is worth saving or work went into it. */
function cappedVerdict(v: Verdict, found: Findings, j: Judge): Verdict {
  if (v.code !== 'pieceCapped') return v
  const save = found.lostFx.find((e) => e.saveAt !== undefined)
  if (save !== undefined) return { code: 'save', x: save.name, n: save.saveAt ?? 0 }
  return guarded(v, found, j, found.copy.plus)
}

function gemRow(g: Ground, copy: Copy): CleanRow {
  const gem = lookGem(copy, g.judge)
  return rowOf(g.world, { id: copy.id, kind: 'gem', verdict: gem.verdict, copies: [copy], lanes: lanesOf([copy]), facts: { gem } })
}

export interface Cleanup {
  rows: readonly CleanRow[]
  /** the answer for an item that is not held, as if one had just dropped */
  ask: (item: string) => CleanRow
}

function askOf(g: Ground, item: string): CleanRow {
  const copy = copyOf(g.world, item)
  const piece = g.world.piece(copy.base)
  const found = look(copy, g.judge)
  const lanes = new Map<string, number>()
  const row = (kind: RowKind, verdict: Verdict): CleanRow => rowOf(g.world, { id: copy.id, kind, verdict, copies: [copy], lanes, facts: { look: found, ...(piece === undefined ? {} : { piece }) } })
  if (piece === undefined) return row(copy.row === undefined ? 'item' : 'gear', decide(found, g.judge, copy.plus))
  if (found.held !== undefined) return row('piece', found.held)
  const v = pieceVerdict(piece, 1)
  return row('piece', v.code === 'collect' ? { code: 'collectNew' } : cappedVerdict(v, found, g.judge))
}

/** The whole list, and the question for any one item. */
export function* cleanupSteps(world: CleanupWorld): Steps<Cleanup> {
  const g = groundOf(world)
  const calls = yield* settleGear(g)
  const rows: CleanRow[] = []
  for (const [key, copies] of g.groups) {
    const call = calls.get(key)
    const piece = world.piece(copies[0].base)
    if (piece !== undefined) rows.push(...pieceRows(g, copies, piece))
    else if (call !== undefined) rows.push(...gearRows(world, call))
    else rows.push(...copies.filter((c) => !c.worn).map((c) => itemRow(g, c)))
    yield
  }
  for (const h of world.held) if (h.gem !== undefined && isLoose(h.lane)) rows.push(gemRow(g, copyOf(world, h.item, h)))
  const asked = new Map<string, CleanRow>()
  const ask = (item: string): CleanRow => {
    const key = `${sourceItemKey(item)}|${item.toLowerCase()}`
    const had = asked.get(key) ?? askOf(g, item)
    asked.set(key, had)
    return had
  }
  return { rows, ask }
}

export const cleanup = (world: CleanupWorld): Cleanup => finish(cleanupSteps(world))
