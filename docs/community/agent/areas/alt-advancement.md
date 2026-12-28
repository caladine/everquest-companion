# Alternate Advancement

Read this before you change the Alt. Adv. tab, how an AA rank is worked out, the AA table and its corrections, or the
unspent points warning. Asks: [alt-advancement.md](../../requirements/alt-advancement.md). What the game's window and
`/alt list` print: [MEASURED.md](../MEASURED.md), "Alternate advancement".

## The table and its corrections

- `shared/aaTable.generated.ts` mirrors the cached wiki page. Never edit it by hand: when `tests/aaTable.test.mts` is red,
  run `scripts/gen-aa-table.mts` again.
- What the game, the log or Daybreak's notes say over the wiki goes in `shared/aaOfficial.ts`, each entry with a source and a
  date. Every reader uses `AA_ROWS`. Owner: only the facts, never a post's guesses.
- **When the wiki catches up, an entry retires.** One the page states only in part keeps the rest. Before a retired entry
  goes, check the page's number against the log: the AA window was wrong once (next point).
- **The window and `/alt list` print `Cost per Level: 5` for a rank 4 the game gives free.** The log at the level 55 ding says
  `You have improved Unbound Cascade 4 at a cost of 0 ability points.` The log wins over the window.
- `?` means nobody knows yet: a price, value or level. Never fill it with a guess. A `?` level is never treated as met.
- **What proves a rank's number from the logs:** a purchase line (rank and price), or a list block whose rank is fixed by the purchase
  lines or the window's Cur/Max: the rank held, or the one printed beside it. The tables are `BOUGHT_COSTS`, `LISTED_COSTS` and
  `LISTED_VALUES` in `aaOfficial.ts`. A rank between two known ones that no line printed stays `?` (Natural Durability 6).
- A value a patch changed and the page still states: `valueAt` with `was`, the old number. When the page moves on, the page stands.
- Levels from a Next Rank panel go in `NEXT_RANK_LEVELS`. Where the page has one level for the whole row, the ranks after that one turn `?`:
  the page's level cannot hold for them.
- A filled value also makes `/alt list` readable: a maxed row whose top rank was `?` fell back to the purchase lines.
- **Never take a level from the current-rank panel of a new AA** ("Level: 1" is wrong, owner). Only the Next Rank panel is
  right.
- **A rank count above the game's makes a maxed AA read as not owned.** The list prints one block for a maxed AA and one
  for an unowned AA. With too many ranks in the table, that lone block reads as rank 0 and beats the purchase line. The
  fix is the row's rank count, not the order of proof (Turn Summoned did this).
- A top rank that depends on the classes goes in `CLASS_TOPS` (`aaBoard.ts`), not in the corrections. Read the top from
  the board (`max`), not from the row.
- `Ability Timer(s): <n>` in a description is a shared reuse group, not a time. `Refresh Time` is the time. No code may
  key on the number. The reuse line in the log is matched by the AA's name.
- The wiki and the game use two names for the race lines (`Class Reincarnation: <race>`, `Race Reincarnation: <race>`);
  both are read and the game's is the key.
- An AA renamed on the wiki also moves the keys in `aaEffectTable.ts` and `aaStats.ts`.
- What the page's shapes need from the parser is in [DATA_REFRESH.md](../DATA_REFRESH.md).

## Which rank the character holds

The first source that says something wins (owner; `shared/aaRanks.ts`): the latest `/alt list`, the player's own lines using
the AA, the player's pick, purchase lines, then free grants.

- A list is out of date until the player zones after a purchase, so a later purchase beats it. Purchases before the zone-in
  that came before the list are superseded, because respecs exist. A list from before a patch reads raised rows too low.
- **A one-rank AA the list printed is "can't tell"**, never owned and never for sale: the list prints it the same way both
  ways. It leaves the counts and gets its own card.
- **Two blocks that read as one rank are settled by their prices** (`pairRankByCost`), and when the prices cannot, the list says nothing
  and the log decides. Burst of Power's ranks 3 to 8 print the same percent, so the list said 3 for a held 7. A lone block at another
  rank's price is no proof either. A price the page leaves at `?` and the log states goes in `aaOfficial.ts`.
- The log beats the wiki on the top rank too, and on the name.
- **A spell's tier is not an AA rank.** Divine Aura, Rampage and Stoicism are both a spell and an AA. `Stoicism VI` is the
  spell at tier VI; reading it as an AA made a sixth rank to buy. The shared names and their tops are in
  `shared/aaSpellNames.ts`, with a copy in the engine (`combo/evidence.rs`) held equal by `tests/aaList.test.mts`. A record
  that mixes both is dropped, never guessed.
- A numeral I does not prove an AA: `Lifetap I` is a spell.
- A free rank counts as held once its level and required AAs are met (owner). Text the reader cannot understand grants
  nothing. Not measured: whether Lay on Hands and Hunter's Attack Power grant their ranks one by one.
- A race purchase line states no rank, so a race's rank is the number of reincarnations into it.
- A reincarnation from before the log began is not counted. Loadout swaps are not detected.
- For those three names a cast line with no numeral does not prove the AA. `tests/aaList.test.mts` goes red when a data refresh adds a
  shared name: add it to the table and to the engine's copy by hand.
- `aaPickHeard` is the one rule for the rank picker: the picker is closed when the `/alt list` states the rank, and a rank below one the
  log saw used cannot be picked.
- Two rows can share one AA key (only Quick Evacuation does). Counts, totals, recommendations and the plan's difference take one per
  key; lists show both. Compare rows by key, never by object.

## Which rows count

- **Only the classes shown.** The game gives a character the Class and Archetype AAs of the loadout in force, but the log
  holds purchases from earlier ones. Those are kept under All AAs, marked "from another loadout", and stay out of every count.
- An Archetype row is "mine", "may apply" or "other" (`shared/aaArchetypeClasses.ts`, from `/alt list` runs). "May apply" is
  shown and never counted.
- With no classes known, a held rank counts.
- The app cannot see the character's other loadouts, so it never says "nothing left to buy".
- The Points card's "spent" uses the wiki's prices: the game's own total is not in the log.

## Stat cap after reincarnating

`shared/reincarnationCap.ts`: hard 510 with no reincarnation. Each one raises it and makes it soft; a point past a soft cap
counts a fifth. Planar Power raises it either way. Best in slot reads this.

## Unspent points

- The game stops **AA points** at 50 unspent, not experience, whatever its own line says (MEASURED.md, "AA point cap"). The
  words never say "experience".
- **The "!" can be switched off per character, and nothing turns it back on** (owner: "We don't know if he has other classes he
  could go spend them on; only he knows that"). The app never hides the warning by itself.
- At the cap, the pace says "At AA cap" (owner: "too much text"). The XP overlay's AA row still reads 0.00 there: it gets no
  leveling data.

## The screen

- The nav says "Alt. Adv.", the page "Alternate Advancement".
- The stat summary only adds up what is held; no comparison column, no struck-out AAs.
- An effect list whose length is not the rank count shows its label only, never "none".
- Not built: the list toolbar (All, Can still buy, Activated, Group by), the pace sparkline, clickable pips, starting a
  timer from an AA.

## Open

- Unbound Destruction rank 4 has no value: a list prints the rank held and the next, so it takes a Wizard loadout of level 50 or more.
  Rank 3 is 5% (three lists), not the page's 6 (MEASURED.md).
- Rampage rank 2 prints at cost 5 in every list since 2026-12-02; the table keeps the 4 the page states and the log charged on 2026-10-23.
- A level 55 ding of the classes of Unbound Drain, Nature, Clarity and Life settles whether their rank 4 is free. The page
  says 5 points.
- Distant Strike (level 51, the page says 55) rests on one AA window (2026-12-08). Living Shield has 3 ranks since the owner's window of
  2026-12-28, as the page says; the window of 2026-12-08 showed 2.
- A pair whose lower rank is still `?` and whose upper one is known reads one too high (Natural Durability 6 with 7 beside it would read 7).
  Not seen in a log yet.
- Combat Fury rank 5: the Current Rank panel says level 51 (the owner's window, 2026-12-28) and the log bought it at level 52. The table
  still says level 1, because a level is never taken from that panel. The owner can lift that for a rank he holds.
- The page's own sentence states the top rank of Combat Agility, Combat Stability, Innate Eminence, Innate Spell Resistance, Finishing Blow,
  Fury of Magic and Healing Adept, but the tab's rank list still shows `?` there: only the level of such a sentence is read.
