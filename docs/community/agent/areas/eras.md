# Eras and expansions

Read this before you change what counts as "in the game now", an Era menu, or any list that hides rows by expansion.
Asks: [expansions-era.md](../../requirements/expansions-era.md).

## Two questions, never mixed

- **Is it in the game today?** `donorEra` (items), `mobOutOfEra`, `questOutOfEra`. Reads the clock, Preferences >
  Expansions and the player's log: a thing the player looted or a zone they entered is in.
- **Which release is it from?** `itemExpansions`, `mobExpansions`, `zoneExpansion`. Never reads the log: a Kunark zone
  you entered is still Kunark. The Era menu of a tab asks this one.

## The rule (owner)

- A thing whose wiki page names the current era, or no era, is in. A page that names an unreleased one is out.
- **An out-of-era banner beats the zones.** A classic zone or a classic dropper never lets a thing back in: that once
  let in about 108 mobs, such as Eejag, bannered Kunark in Lavastorm.
- The player's own log is the only exception, and it holds everywhere: a mob killed, conned or looted, an item looted,
  a zone entered. Nothing else may depend on the player having seen a thing.
- Lists that recommend hide what is out. Lookups (search, detail pages) show it with a tag.
- Blanket rules only, never a list of names.

## The current era

- `currentEra()` (`shared/eraScope.ts`) is the latest ladder step (classic, Kunark, Velious) that is released and not
  unticked. Release dates live once, in `shared/expansions.ts`; Kunark's is the instant `KUNARK_LAUNCH`.
- Nektropos Castle is side content: unticking it takes its zones out and never moves the ladder.
- The name on screen is `currentEraLabel`: every release that counts, oldest first, never only the newest (owner).
- A dated release nobody decided follows its date. Any change by the player decides it for good. An undated release
  (Velious) is only ever ticked by the player.
- The red "!" is `EraWarning` over `shared/eraWarnings.ts eraDisagreements`. A new Current era control puts it beside
  itself; never write a second disagreement rule.

## One era control per tab

- It is `components/EraFilterChip.tsx`, with the rule in `shared/eraView.ts`. The tab's lists read `useEraView`. Never
  write a second era toggle.
- **The menu binds every result** (owner, 2026-12-14: "all era tabs need to correct control era results"). An item of an
  unticked release is out of the tab's lists and picks even when it is looted, held or worn (`plannerData.leftOutHere`,
  hook `useLeftOut`). A worn item still shows where a tab shows what you wear.
- The "Current era" check inside the menu is the other question, so there a looted item and a held copy still pass.
- An `EraView` is one object per choice: key memos and caches on it.
- `eraFilterChoices` (`itemEra.ts`) alone says which ladder eras are in play. It stops at the first unticked step, as the current era
  does. The Raid Targets board reads it too: an unticked step hides its panel and leaves the tally, but kills there are still
  detected.

## Traps

- **Every cache over an era answer keys on `metVersion()` or `eraVersion()`** (a renderer fetch: `scopeGeneration()`, and
  asks again on `useMetVersion`). A cache without the key froze at first use and stayed wrong after a release or a
  Preferences change. A cache keyed by an edge must hold its verdict too.
- **The stored `outOfEra` flags are build marks, not answers.** Scripts never read the clock or a preference: the data
  build bakes against `DATA_BUILD_ERA` (classic). Read a mob through `mobOutOfEra`, a spell through
  `shared/spellEra.ts spellOutOfEra`, a drop or merchant row through `itemSourceOutOfEra`, a quest item row through
  `questRowOutOfEra`. Read raw, everything Kunark stays out.
- A row copied off a mob must carry the mob's banner beside the flag, or it cannot be lifted later.
- The quest item pack keeps its build-era order: a reader that lists rows ranks them again (`questRankRows`). Its row cap
  is per kind and per era, so a dropper the build ranks last is still packed.
- An item only layer 3 dates (a cultural breastplate) carries `eraOpens`. Without it 640 gear rows stayed listed with
  Kunark unticked.
- A new era banner on the wiki names no era until it has a row in `TAG_ERA` (which expansion), and one in `PAGE_ERA` (the copy of the
  wiki's `Template:PageEra`, in or out), both in `shared/planner/era.ts`. Look for new ones after a delta.
- One builder makes a row's era evidence: `main/planner/eraEvidence.ts eraEvidenceOf`. A new index that shows an era takes
  its fields from it, or two lists disagree about one item. The item card and a mob's drop list do not use it yet: they
  read the banner and drops only.
- A quest leaves the era when its `startZone` is unticked side content, or a later expansion's zone in the zone table,
  whatever its banner says (`questStartsLater`; Essence Lens Quest is bannered Kunark and starts in Western Wastes). A
  start zone the player has entered stays in.
- An item given only by such quests goes out over its own banner (`overTag`), but a drop zone always beats that.
- A wiki page the app writes is bannered with the page's own era (`era.ts pageEra`, from the zone table), never the
  player's era.
- Overlay windows must follow the preference themselves (`useExpansionPrefsFeed` in `overlay/main.tsx`).
- Item marks read the derived layer (`eraDerivations`), as a Gear row does. A name two pages share takes its own page's answer.
- Main derives eras without the log, so `donorEra` drops an `overTag` edge whose start zone the log has entered. Only the strongest
  edge's zone is checked.
- "The database does not know this item" (null) and "the answer is on its way" (undefined) are two states
  (`useItemMarksSettledReader`). Only the first is the Unknown era; a pending row stays out until its answer lands.
- The Recommended tab ignores the derived layer on purpose (`progressionPlan.ts eraLegal`).

## Unknown era

- The Current era filter hides only what is positively out of era (owner, 2026-11-20: "lets show items that we can't
  figure out the era"). A row nothing dates is shown with an `Unknown Era` chip, unless the player
  unticks "Unknown era" in that tab's Era menu (ticked by default, owner). One rule for Gear, Exaltations and the
  Wish list. `tests/unknownEraShown.test.mts` prints how many rows are in that state.
- Recommenders are stricter: Best in slot and the Plan route take only a positive in-era (`eraUnconfirmed`, `eraLegal`).
  Ask the owner before changing that.
- An item page states its era with a banner template at its top (`{{Classic Era}}`). A quest reward with no dropper and
  no banner stays unknown until its page gets one and the data is refreshed.

## Tests

- Unit tests stand on `TEST_DAY`, the day after Kunark opened. A test about a release date calls
  `setEraClock(() => day)` and puts it back with `setEraClock(null)`; one that sets preferences restores them too. The
  app and e2e read the real clock.
- When a zone's page is renamed on the wiki, its ZEM row can drop out of `zoneRecommended.json`: `gen-zone-recommended.mts` reads
  only the item cache. That happened to Chardok when its page lost "(Pre-Revamp)". Reading the page cache too adds 27 unrelated rows.
