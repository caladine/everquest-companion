// SPELLS THE GAME HAS AND THE WIKI DOES NOT (fork issue #45, 2026-12-20).
//
// The removals list's mirror image. `spells.json` is a scrape of eqlwiki and is rewritten
// wholesale, so a row hand-added to it is gone on the next scrape. A spell the game casts and the
// wiki has no page for lives here instead, appended at load by `applySpellAdditions`
// (`spellAdditions.ts`), and projected into the engine's sidecar by
// `scripts/gen-engine-spell-overlay.mts` so the parser and the fold read the same row.
//
// WHY IT MATTERS: a landing line is recognised only through a catalog row's message. With no row,
// "a bloodthirsty ghoul enters an accelerated frenzy." parses as unknown, so the buff never gets a
// card or a Durations row and cannot be tracked.
//
// THE BAR: every field must come from the game's own client files (`spells_us.txt`,
// `spells_us_str.txt`) or its own text (the AA description), never from a guess. `source` says
// which. Fields the buff model does not read (mana, cast time, classes) are left out rather than
// invented. `classes` especially: an AA is not a spell anyone scribes, and a class column would
// make the level panels offer it as one.
//
// AN ADDITION STEPS ASIDE BY ITSELF: if the wiki gains a page under the same name, the scraped row
// wins and the addition is skipped (the report counts it as `superseded`, and the audit test asks
// for it to be deleted).

import type { SpellEntry } from '../../shared/types'

export interface SpellAddition {
  /** The row exactly as `spells.json` would carry it. */
  row: SpellEntry
  /** ISO date the fields were read from the client files. */
  verified: string
  /** Where each field came from. */
  source: string
}

export const SPELL_ADDITIONS: readonly SpellAddition[] = [
  {
    row: {
      name: 'Frenzied Burnout I',
      durationText: '1 minute 6 seconds',
      durationMs: 66000,
      targetType: 'Pet',
      // Burnout's own type: the AA grants overhaste, and the type only has to read as beneficial.
      spellType: 'Haste',
      msgCastOnOther: 'Someone enters an accelerated frenzy.',
      illusion: false,
      effects: [
        'Increase Armor Class by 75',
        'Increase Overhaste by 15%',
        'Increase Strength by 20',
        'Increase Attack by 200',
        'Increase Flurry Chance by 5%',
        'Increase Accuracy by 10%'
      ]
    },
    verified: '2026-12-19',
    source:
      "spells_us.txt id 2754 (name); spells_us_str.txt 2754 ' enters an accelerated frenzy.' " +
      "(landing); the Companion's Fury AA text, aaTable.generated.ts (0:01:06 and the effects). " +
      'The fixture g1-group-lifecycle.log:42-43 prints the landing.'
  },
  // No landing or wear-off text, because the game has none: the engine lands it on the Dirge's own damage line
  // (engine/crates/fold/src/modules/buff_echo.rs). Fork issue #17.
  {
    row: {
      name: "Denon's Desperate Echo",
      durationText: '2 ticks',
      durationMs: 12000,
      targetType: 'Single',
      spellType: 'Detrimental',
      illusion: false
    },
    verified: '2026-12-27',
    source:
      "spells_us.txt id 74148 (name; duration formula 5, cap 2 ticks), which id 742 (Denon's Desperate Dirge) " +
      'triggers at 100%; spells_us_str.txt 74148 has no text at all; the game tooltip: Target Single, Duration ' +
      '0:12, Resist Unresistable.'
  }
]
