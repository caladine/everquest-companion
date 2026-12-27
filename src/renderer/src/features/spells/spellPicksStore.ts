// spells/spellPicksStore.ts - THE SPELLS YOU PUT IN A SUGGESTED SET YOURSELF (fork #57).
//
// Kept per character and per suggested kind ("Combat, not globally all spell sets"), one `kind>out>in`
// mark a pick, in the shared per-character marks store (lib/characterMarks.ts, as Best in slot's locked
// items are). The rules are pure, in src/shared/spellSetOverrides.ts. Read by
// useSpellSetSuggestInputs.ts alone, so the Suggested pane, the workbench's palette and the overlay's
// feed always agree.

import { useMemo, useSyncExternalStore } from 'react'
import { overrideMarks, overridesFromMarks, withPick, withoutPick, type SpellSetOverrides } from '@shared/spellSetOverrides'
import type { SuggestPaneKind } from '@shared/spellSetSuggest'
import { createMarksStore, marksBlockedText } from '../../lib/characterMarks'

export const SPELL_PICKS_KEY = 'eq.spells.setPicks.byCharacter'

export interface SpellPicks {
  /** stable identity until a change or a character switch, so a sound memo dependency */
  overrides: SpellSetOverrides
  /** put `spell` in place of the suggested `out`, in this kind's set */
  pick: (kind: SuggestPaneKind, out: string, spell: string) => void
  /** back to the suggested `out` */
  undo: (kind: SuggestPaneKind, out: string) => void
  /** why a pick cannot be made now (no character yet, or still reading it); null when it can */
  blocked: string | null
}

const store = createMarksStore({ key: SPELL_PICKS_KEY, storage: () => localStorage, bridge: () => window.eq })

const change = (to: (all: SpellSetOverrides) => SpellSetOverrides): void => store.edit((marks) => overrideMarks(to(overridesFromMarks(marks))))

export function useSpellPicks(): SpellPicks {
  const snap = useSyncExternalStore(store.subscribe, store.snapshot)
  return useMemo(
    () => ({
      overrides: overridesFromMarks(snap.keys),
      pick: (kind, out, spell) => change((all) => withPick(all, kind, out, spell)),
      undo: (kind, out) => change((all) => withoutPick(all, kind, out)),
      blocked: marksBlockedText(snap.status, 'Swapped spells')
    }),
    [snap]
  )
}
