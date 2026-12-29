# Developer text players can see (2026-12-06)

The owner, on a table of rules in the Pets tab: "These feel like developer messages that no one cares about", and "shrink or remove it
if it's 'Dev' info". The other tabs were scanned for the same and fixed ("sure unless we intentionally added it via a directive from me").
The evidence that left the screen is in the header of `src/shared/spellUpgrade.ts` (what "measured", "reported" and "inferred" mean),
[MEASURED.md](../agent/MEASURED.md), "the second player's pets" (off-hand swings), and [tradeskills.md](../agent/areas/tradeskills.md) ("Nothing guessed").

## Kept on purpose

- **Gear > Plan, the Ranged role's text** (`planBlurb.ts`): the owner asked for the reasoning ("so STR isn't used in ranged at all??
  confused"), and ruled that it says the claim is players' report, not a measurement. `tests/planBlurb.test.mts` pins both.
- **Leveling > Guide, the source line** ("From your log since ..."): it names the archive setting the numbers depend on, which the
  owner asked for.
- **"Data engine did not start: ..."** at launch: an error a player reports, so the title stays the one the reports match.
- **Pets, off-hand swings:** the switch between the Pet Guide's number and the logs' is the owner's.
- Plain already: the Macros tab's rule sources, the zone-size hovers, the help texts in Combat and Preferences.

## The words to use

- Not "measured", "the engine", "a fold", "a witness", "the owner's log", a date of evidence or a plan's name.
- Waiting: "Reading your log... loot appears in a moment." or "Still reading your log; try again in a moment."
- Where a number comes from: "from logged fights", "from real combat logs", "from community tooltip captures".
- One unknown said in many places is one shared phrase: `FAIL_CHANCE_UNKNOWN` in `src/shared/tradeskillChance.ts`.

## How to scan again

A script over `src/renderer/src` and `src/shared` with comments stripped, keeping string literals and JSX text of six words or more that
hold a marker: a date, "measured", "owner", a JOS number, a plan or doc path, a log line count, "engine", "fold", "witness", "nobody has
measured". Read each hit by hand. Leave out release notes, the Performance panel, test ids and text never drawn (an alert's
`unverifiedReason`, a Sky reward's `evidence`). It misses text built from pieces at run time.
