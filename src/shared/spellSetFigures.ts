// spellSetFigures.ts - A SUGGESTED CAST GEM'S FIGURES (fork #13; the Loadout tab folded in 2026-11-30).
//
// The Loadout tab drew each combat and heal spell with its figures ("146 dmg · 32 dps · 99 mana");
// the suggested set does too, read off the same ranked tables (`bestSpellsAt`) that placed the gem,
// or, under Simulate upgrade, the same tables read at least at that rank. Split out of
// spellSetSuggest.ts at its line ceiling. Pure. Tests: tests/spellSetBuffSide.test.mts.

import { TAB_LABEL, TAB_ORDER, type BestSpellTab, type BestSpellsTable } from './bestSpells'
import type { SpellMetrics } from './spellMetrics'
import { withoutRank } from './spellSetRankHints'

/** A cast gem's figures at the rank it is read at: damage or healing, per second, and mana. */
export interface GemFigures {
  /** A heal or heal over time: the figures are healing. */
  heal: boolean
  amount?: number
  perSec?: number
  mana?: number
}

const HEAL_TABS: ReadonlySet<BestSpellTab> = new Set(['heal', 'hot'])

function figuresOf(m: SpellMetrics, mana: number | null, heal: boolean): GemFigures {
  const amount = heal ? m.heal : m.damage
  const perSec = heal ? m.hps : m.dps
  return {
    heal,
    ...(amount === undefined ? {} : { amount }),
    ...(perSec === undefined ? {} : { perSec }),
    ...(mana === null ? {} : { mana })
  }
}

/** Each gem's figures from the first table that lists it (damage tables first), where one does. */
export function withFigures<G extends { name: string; figures?: GemFigures }>(gems: readonly G[], tabs: Readonly<Record<BestSpellTab, BestSpellsTable>>): G[] {
  const rows = new Map<string, GemFigures>()
  for (const t of TAB_ORDER) {
    for (const r of tabs[t].shown) if (!rows.has(r.name)) rows.set(r.name, figuresOf(r.metrics, r.mana, HEAL_TABS.has(t)))
  }
  return gems.map((g) => {
    const figures = rows.get(g.name)
    return figures === undefined ? g : { ...g, figures }
  })
}

/** "146 dmg · 32 dps · 99 mana", or "300 heal · 25 hps · 40 mana"; "-" where the source states nothing. */
export function gemFiguresText(f: GemFigures): string {
  const n = (v: number | undefined): string => (v === undefined ? '-' : String(Math.round(v)))
  return f.heal
    ? `${n(f.amount)} heal · ${n(f.perSec)} hps · ${n(f.mana)} mana`
    : `${n(f.amount)} dmg · ${n(f.perSec)} dps · ${n(f.mana)} mana`
}

const TABLE_JOB: Readonly<Record<BestSpellTab, string>> = { dd: 'Direct damage', dot: 'DoT', aoe: 'Area damage', heal: 'Heal', hot: 'Heal over time' }

/** A gem's job in plain words, off its `why`: "DD #1, rank III seen" is "Direct damage"; a buff's stats stay. */
export function gemJobText(g: { why: string; rank?: number }): string {
  const why = withoutRank(g.why, g.rank ?? 0)
  if (why === 'Malo') return 'Lower resists'
  const tab = TAB_ORDER.find((t) => why.startsWith(`${TAB_LABEL[t]} #`))
  return tab === undefined ? why : why.replace(/^\S+ #\d+/, TABLE_JOB[tab])
}

/** Where the table that picked a cast gem ranks it: 1 for "DD #1"; undefined for a role or a buff. */
export function gemPlace(g: { why: string }): number | undefined {
  const at = /^\S+ #(\d+)/.exec(g.why)
  return at === null ? undefined : Number(at[1])
}
