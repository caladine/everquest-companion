// OUR-SIDE ADDITIONS TO THE SCRAPED SPELL DB — THE MECHANISM (fork issue #45).
//
// The list and its bar are next door in `spellAdditionsList.ts`. This pass runs right AFTER the
// removals in `loadSpellDb`, so durations are derived and corrections apply to an added row the
// same as to a scraped one. The engine runs the same pass over the same rows
// (`engine/crates/eqlog/src/spelldb/passes.rs` `apply_additions`, and the fold's
// `combat/spellfacts.rs`), fed by the sidecar.

import type { SpellEntry } from '../../shared/types'
import { SPELL_ADDITIONS } from './spellAdditionsList'

export { SPELL_ADDITIONS }

export interface AdditionsReport {
  /** Rows appended. */
  added: number
  /** Additions skipped because the scrape now has a row by that name: delete them from the list. */
  superseded: string[]
}

/** The scraped rows plus every addition the scrape does not already carry by name. */
export function applySpellAdditions(spells: readonly SpellEntry[]): {
  spells: SpellEntry[]
  report: AdditionsReport
} {
  const have = new Set(spells.map((s) => s.name))
  const out = [...spells]
  const superseded: string[] = []
  for (const a of SPELL_ADDITIONS) {
    if (have.has(a.row.name)) {
      superseded.push(a.row.name)
      continue
    }
    out.push({ ...a.row })
    have.add(a.row.name)
  }
  return { spells: out, report: { added: SPELL_ADDITIONS.length - superseded.length, superseded } }
}
