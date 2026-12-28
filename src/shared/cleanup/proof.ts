// cleanup/proof.ts — THE PROOF UNDER A ROW (fork #59): every question the judge asked of the item (`Findings`) and its
// answer, one short line each. Safe means every one is clear. It decides nothing. Pure.

import { coinText } from '../auctionLedger'
import type { ItemRowFacts } from '../itemUse'
import { moveInHint, type HeldCopy, type HeldPlace } from '../collections/held'
import { skillModText } from '../planner/skillMod'
import type { Copy } from './copies'
import { RAISED_FROM, realNote, type Findings } from './judge'
import { nameAt, type Purpose } from './purpose'
import { groupOf, whyWords } from './reasons'
import type { CleanRow } from './rows'
import type { CleanupPiece } from './types'

/** clear: nothing against it; ask: not known; use: it has a use; none: looked for, none found; info: said, not judged. */
export type ProofMark = 'clear' | 'ask' | 'use' | 'none' | 'info'

export interface ProofLine {
  q: string
  mark: ProofMark
  a: readonly string[]
}

export interface ProofAsk {
  /** how a place is called */
  place: (lane: string) => string
  /** any "always keep" setting is on */
  rules: boolean
}

const line = (q: string, mark: ProofMark, ...a: string[]): ProofLine => ({ q, mark, a })

function gearAnswer(f: Findings): ProofLine {
  const { copy, gear } = f
  const by = gear.by.map(nameAt).join(' and ')
  if (copy.worn) return line('Gear', 'use', 'You wear it')
  if (f.sheet !== undefined) return line('Gear', 'use', whyWords(f.sheet))
  if (copy.row?.slots.includes('AMMO') === true) return line('Gear', 'ask', 'Ammunition is not judged')
  if (gear.v === 'other') return line('Gear', 'ask', `Only ${copy.row?.classes.join(' ') ?? 'another class'}`)
  if (gear.v === 'yes') return line('Gear', 'clear', `${by} ${gear.by.length > 1 ? 'beat' : 'beats'} it in every number`)
  if (gear.v === 'now') return line('Gear', 'ask', `${by} only ${gear.by.length > 1 ? 'win by their' : 'wins by its'} level`)
  return line('Gear', 'ask', 'Nothing you keep beats it in every number')
}

function effectAnswer(f: Findings): ProofLine {
  const stuck = f.lostFx.find((e) => e.saveAt === undefined)
  if (stuck !== undefined) return line('Exaltation', 'ask', `${stuck.name} cannot come out`)
  if (f.lostFx.length > 0) return line('Exaltation', 'use', `Save ${f.lostFx[0].name} first, at +${String(f.lostFx[0].saveAt ?? 0)}`)
  return line('Exaltation', 'clear', ...(f.hadFx.length === 0 ? ['None'] : f.hadFx))
}

const LINES = 6

function purposeAnswer(q: string, list: readonly Purpose[]): ProofLine {
  if (list.length === 0) return line(q, 'none', 'None found on the wiki')
  const mark = list.some((p) => p.v === 'keep') ? 'use' : list.some((p) => p.v === 'ask') ? 'ask' : 'clear'
  const rank = { keep: 0, ask: 1, over: 2 }
  const words = [...list].sort((a, b) => rank[a.v] - rank[b.v]).map((p) => `${p.name}: ${p.words}`)
  return line(q, mark, ...words.slice(0, LINES), ...(words.length > LINES ? [`and ${String(words.length - LINES)} more`] : []))
}

function sourceAnswer(f: ItemRowFacts): ProofLine {
  const c = f.cleanup
  if (c?.raid !== undefined) return line('Source', 'ask', `Raid drop: ${c.raid}`)
  if (c?.sourced !== true) return line('Source', 'ask', 'Not known, so it may be a raid drop')
  return line('Source', 'clear', 'Known, and not a raid drop')
}

function pageAnswer(f: ItemRowFacts, base: string): ProofLine {
  const c = f.cleanup
  const note = realNote(f, base)
  const said: readonly [boolean, string][] = [
    [c?.temporary === true, 'Temporary item'],
    [note !== undefined, `Wiki note: ${note ?? ''}`],
    [c?.unfinished === true || c?.oddPage === true, 'Unfinished on the wiki'],
    [c?.food === true, 'Can be eaten or drunk']
  ]
  const hit = said.find(([on]) => on)
  return hit === undefined ? line('Item page', 'clear', 'Filled in') : line('Item page', 'ask', hit[1])
}

const HELD_PLACE: Readonly<Record<string, HeldPlace>> = { bags: 'bag', bank: 'bank', depot: 'depot', hoard: 'hoard' }

/** Where the piece waits, in the Collections tab's own words (`moveInHint`). */
function howTo(copies: readonly Copy[]): string | null {
  const held: HeldCopy[] = copies.flatMap((c) => {
    const place = c.held === undefined ? undefined : HELD_PLACE[c.held.lane]
    return place === undefined ? [] : [{ place, tier: c.plus, count: c.count }]
  })
  return moveInHint(held)
}

/** How to compare a copy with the one in the book. */
function toCheck(row: CleanRow, piece: CleanupPiece): ProofLine[] {
  const look = line('To check', 'info', 'Open the collection window and search its name')
  if (piece.tier === undefined || row.facts.copies[0].plus <= piece.tier) return [look]
  return [line('Level', 'ask', `Higher than the +${String(piece.tier)} in your collection, so keep it`), look]
}

function pieceLines(row: CleanRow, piece: CleanupPiece): ProofLine[] {
  const tier = piece.tier === undefined ? '' : `, at +${String(piece.tier)}`
  const book: Readonly<Record<CleanupPiece['inBook'], ProofLine>> = {
    yes: line('Collection', row.verdict.code === 'pieceBoth' ? 'ask' : 'clear', `It is in your collection${tier}`),
    maybe: line('Collection', 'ask', 'Its page was completed once. This copy may be a spare, or the piece taken out'),
    no: line('Collection', 'none', 'Nothing shows it in your collection')
  }
  const out = [book[piece.inBook], line('Page', 'info', `${piece.page}, ${piece.book} book`)]
  if (row.verdict.code === 'mergeCollect') out.push(line('First', 'info', 'Merge your copies, then collect the one you get'))
  const how = row.act === 'collect' || row.act === 'combine' ? howTo(row.facts.copies) : null
  if (how !== null) out.push(line('How', 'info', how))
  const sheet = row.facts.look?.sheet
  if (piece.inBook === 'no' && sheet !== undefined) out.push(line('Gear', 'info', `${whyWords(sheet)}. You can take it out again`))
  return row.verdict.code === 'pieceBoth' || row.verdict.code === 'pieceMaybe' ? [...out, ...toCheck(row, piece)] : out
}

function gemLines(row: CleanRow): ProofLine[] {
  const { gem } = row.facts
  if (gem === undefined) return []
  const out = gem.fx.map((e, i) => {
    const by = gem.by[i]
    if (by === undefined) return line(e.name, 'use', 'Nothing you wear or keep has it')
    return line(e.name, by.loose === true ? 'ask' : 'clear', `${by.fx.name} on ${by.name}, ${by.loose === true ? 'not in use' : 'in use'}`)
  })
  if (row.verdict.code === 'effectProc') out.push(line('Proc', 'ask', 'Both hands can use one'))
  return out
}

const SPOTS = 3

function whereLine(row: CleanRow, ask: ProofAsk): ProofLine[] {
  const { copies } = row.facts
  const words = copies.flatMap((c) => {
    if (c.held === undefined) return []
    const { spots } = c.held
    const more = spots.length > SPOTS ? ` and ${String(spots.length - SPOTS)} more` : ''
    const at = c.worn ? 'worn' : `${ask.place(c.held.lane)}, ${spots.slice(0, SPOTS).join(', ')}${more}`
    return [copies.length > 1 ? `+${String(c.plus)} ${at}` : at]
  })
  return words.length === 0 ? [] : [line('Where', 'info', ...words)]
}

function priceLine(row: CleanRow, noTrade: boolean): ProofLine {
  if (row.price === undefined) return line('Merchant', 'info', 'Price not known')
  return line('Merchant', 'info', `Pays about ${coinText(row.price / 1000)}${noTrade ? '. No Trade, so not known if they take it' : ''}`)
}

/** What the player themselves said of it. */
function keepLines(f: Findings, ask: ProofAsk): ProofLine[] {
  const rule = f.rule === undefined ? line('Always keep', 'clear', 'Not in your settings') : line('Always keep', 'use', whyWords(f.rule))
  const kept = f.held === undefined ? line('Keep', 'clear', 'Not kept, locked, wished for, planned or in a loadout') : line('Keep', 'use', whyWords(f.held))
  return ask.rules ? [rule, kept] : [kept]
}

function gearLines(f: Findings): ProofLine[] {
  const mods = f.copy.row?.skillMods ?? []
  const out = [gearAnswer(f)]
  if (mods.length > 0) out.push(line('Skill bonus', f.lostMod === undefined && f.gear.by.length > 0 ? 'clear' : 'ask', mods.map(skillModText).join(', ')))
  out.push(effectAnswer(f))
  if (f.copy.plus > 0) out.push(line('Level', f.copy.plus >= RAISED_FROM ? 'ask' : 'clear', `+${String(f.copy.plus)}`))
  return out
}

function spellLine(f: Findings): ProofLine[] {
  if (f.spell === undefined) return []
  if (f.spell.known === null) return [line('Spellbook', 'ask', 'Not read yet')]
  return [f.spell.known ? line('Spellbook', 'clear', 'You have this spell') : line('Spellbook', 'use', 'You do not have this spell')]
}

function judged(row: CleanRow, f: Findings): ProofLine[] {
  const facts = f.facts
  if (facts?.page !== true) return [line('Item page', 'ask', 'Not known to the app')]
  const gear = f.copy.row !== undefined
  const out = [...(gear ? gearLines(f) : []), ...spellLine(f)]
  const quests = f.purposes.filter((p) => p.kind === 'quest')
  const flagged = quests.length === 0 && facts.cleanup?.questFlag === true
  out.push(flagged ? line('Quests', 'ask', 'Flagged as a quest item, no known quest takes it', ...facts.rewardOf.map((q) => `${q}: only gives it`)) : purposeAnswer('Quests', quests))
  out.push(purposeAnswer('Tradeskills', f.purposes.filter((p) => p.kind === 'recipe')))
  if (!gear && facts.other?.startsWith('Effect') === true) out.push(line('Effect', 'use', facts.other.replace(/^Effect: /, '')))
  if (row.verdict.code === 'alike') out.push(line('Alike', 'ask', `${row.verdict.x ?? 'Another'} has a use, so this may too`))
  return [...out, sourceAnswer(facts), pageAnswer(facts, f.copy.base)]
}

/** Every question asked of the row's item, and its answer. */
export function proofOf(row: CleanRow, ask: ProofAsk): ProofLine[] {
  const { look, merge, piece } = row.facts
  const where = whereLine(row, ask)
  if (row.kind === 'gem') return [...gemLines(row), ...where]
  if (look === undefined) return where
  const kept = keepLines(look, ask)
  if (piece !== undefined) return [...pieceLines(row, piece), ...(row.group === 'safe' || row.act === 'save' ? [effectAnswer(look)] : []), ...kept, ...where]
  const out = [...judged(row, look), ...kept, ...where]
  if (merge !== undefined) {
    out.push(line('Merging', 'info', `Adds ${String(merge.points)} ${merge.points === 1 ? 'point' : 'points'} of ${String(merge.of)}`))
    if (merge.mote !== undefined) out.push(line('Motes', 'info', `${merge.mote} and smaller only raise the lower copy`))
  }
  if (groupOf(row.verdict) !== 'use') out.push(priceLine(row, look.facts?.cleanup?.noTrade === true))
  return out
}
