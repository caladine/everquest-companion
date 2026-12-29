# Shared-logic bug hunt (2026-12-11)

Owner's ask: "do a bugfix round evaluating the different screens and code that is similar and related, like spell code on multiple pages,
upgrade code for items". Every confirmed finding is fixed.

## What to learn from it: one rule, fixed in one place, not carried to its siblings

Before fixing one of these, look for the other readers of the same rule.

- **Spell names that own their numeral** (`spellUpgrade`): the readers on `spellCanonKey`, `spellLineKey` and `parseSpellRank`.
- **The alias group's primary name** (`useAliasAware`): per-character keys still written under the snapshot's name.
- **The quote fold for mob names** (`src/shared/mobKey.ts`): local mob keys.
- **What may be recommended** (the `ratioCounts` ratio, Temporary, Class: NONE, deity): Best in slot had the gates, the Plan route and its
  advisory did not.

## Refuted

- **Re-keying the client spell table** to fix the numeral names: it would have dropped 49 debuffs that have no base row. The fix that shipped
  only adds.
- **An era filter leaves out a row whose era is unknown:** meant so. An unknown is not a pass.

## Open for the owner

- Are Chardok's and Karnor's Castle's trash raid supply in the gear planner, or camps (today)? `RAID_ZONES` in `itemSupply.ts` holds only
  Fear, Hate and Sky until the owner says so.

The other questions of that day are answered: Raid Targets follows the Era chip, Tradeskills' Have swaps in only the depot part, Lady-Regent
Drusella is in Karnor's Castle, and the Gear tab has a deity chip.
