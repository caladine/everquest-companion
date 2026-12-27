# Quest data

Read this before changing the quest pack, its parsers in `scripts/sources/quest*.ts`, or a rule that puts a fact on a step.

- What the files are, how they are built and how to add a field: [DATA_REFRESH.md](../DATA_REFRESH.md), "The quest pack".
- The AI review, overrides, names and misspellings: [QUEST_REVIEW.md](../QUEST_REVIEW.md). How the app uses the data:
  [quests.md](quests.md).
- A wrong value that comes from the wiki page is a wiki fix or a review override, never a hand edit of the data.

## Ids and names

- Stored ticks hold step ids and node keys. Never change `questStepId.ts` (the fold, the hash, the repeat rule), and never
  rename an item on a step: its name is its node key. A misspelt item keeps the page's word and points at our record through
  `QuestItemInfo.page`.
- Step ids move with every override and wiki edit. Rules and tests over shipped data find a step by NPC, kind and item, never
  by id.
- A `#fragment` link is its page, but it is never shown by that page's name: `Pen Key # 5` lands on the page of another key.
- A redirect gives an item its real name only when the target is the same name written fuller: `enchanted platinum` is
  Enchanted Platinum Bar, but Large Bronze Bracers is not Bronze Bracers.
- `QuestEntry.giver` can hold a position or several NPCs. `quests.json` is an engine input and is not changed for it;
  `questPageView.ts` cleans the name.

## The packed form

- A tuple slot is a position, `0` means absent, and ids count from 1. A value that can be 0 uses `null` for absent.
- An enum word the codec does not list is kept as a string; add new words at the end. Flags are written only when true.
- A field the codec does not know rides by name in `extras`. Nothing is lost, but a forgotten slot makes the file bigger, so
  check the size when adding a field. `tests/questPackData.test.mts` holds the size budget.
- Any test over the three files goes through the loader and checks a property, never a pinned record or count: the files
  change at every refresh.
- After editing `questPackPlugin.ts` or `questGuidePlugin.ts`, delete `out-e2e`: the e2e bundle does not notice a plugin
  change.

## Facts put on a step

These run on the final steps, after any override, and stay out of `rulesHash`, so no stored review moves.

- `warn` is a danger only. A tip is the quiet `note`. See QUEST_REVIEW.md for the closed list.
- **The page's own warnings** (owner: "Fix missed warnings but fix the code that misses it"). `questCautionLines.ts` reads
  the whole page for a closed list of shapes; NPC speech, tables and a writer's tale never warn. `questCautionPlace.ts` puts a
  warning on the step it is about, or on the quest as a whole when no step is surely meant. It runs last, after the story
  talks are taken out, or a warning would sit on a step nobody sees. A class the quest's NPCs ask for is one of the shapes.
  After a delta or a rule change run `npx tsx scripts/quest-warnings.mts` (`--all` shows where each went) and read every new
  one on its page.
- A spawn tip about an NPC is a note on the first step that meets it (`questSpawnNotes.ts`). Known miss: a sentence whose
  "he" is someone else, with no name to tell.
- A gate whose line names no faction takes it from the page, else from the faction a kill of the NPC lowers most, never
  from `factions[0]`, which is only page order. It stays unnamed unless one rule gives one faction. Many left unnamed are the
  parser's misreads ("does not work at Indifferent").
- A count the page states and no reading kept is filled in by `questStatedCounts.ts`, only where there is none. Before a new
  rule, list every step it moves and read each page.
- An override's count needs the number beside the item. For "each piece", list the item that many times in `needs`.
- `QuestStep.carry` is a thing to have along and keep.
- A note on a step that yields several items shows on each item's box.
- A link to another quest is read from the data, never from the page's wording: `placeSameHandIns` wants that quest's own
  giver, exactly its items, and a reward nothing else gives. The giver alone also matched the Fiery Avenger's Phylactery to
  the whole of Tome of Ages.

## Reading a page

- A page is a quest page by a quest category or by its `questTopTable` header. Trap: a fresh `scrape:quests` list (after
  deleting `quest-pages.json`) walks categories only, and drops the pages that have just the header (Claw of the Spiritual
  Elder Quest, Beastlord Patriarch Tests, Aid the Kerrans of Kerra Isle, Patriarch Armor Quest) until the wiki files them.
- A Reward section names a scroll by its spell's page (`[[Strike|Spell: Strike]]`); `questPage.ts` `scrollRewards` reads it.
- An item box `{{:Item}}` reaches the AI reader as `[[Item]]`. Deleted, it read as a blank.
- Trials of Cabilis are a list by hand (`questTrials.ts`): the wiki has no category for them. Where the page does not give the
  steps to the last reward, the loader adds a "Currently Unknown" step that asks players to fill in the wiki; it is never
  written to the pack and goes when the page has the steps. When `tests/questsTrials.test.mts` goes red after a delta, add
  `goesOnIn` or see why no link is drawn.
- The item, mob and data-pack caches are not committed; `|soldby` and ground-spawn text ride in the committed
  `item-where.json`.
- Owner, on reading an NPC's ask as a hand-in: "use what the players write in quest steps mainly, infer which items etc if we can when
  needed". The prototype was right about 1 time in 15 (ingredient lists, bag fills, items for others). Do not build it again.
- Prose is a step only when it opens with a known verb and is a whole act. Tips ("if", "bear in mind") and "one of" lists are no steps.
  A short item name is trusted only when it is linked or written in full on the line.
- A say line, then a linked `You receive [[X]]` within 6 lines, is a talk that gives X. A second line from the same NPC ends it, because
  the item is then the reward of the hand-in between.
- A kill or loot line after a hand-in ends that hand-in's reach for the next say line.
- The review's judges can drop steps and givers the page still states. The compare's LOST lines name steps and facts, not a lost giver;
  the quest tests catch that. Check both before accepting.
- An `items.json` change that gives a quest item a recipe can move a quest's reading (an ingredient is no hand-in) and make its override
  stale. Run `quest-review.sh status` after `build:quest-pack`.
- When one of these pages changes, check its owner override again: Rod of Insidious Glamour, Necromancer Epic, Bard Epic, Bard Lambent
  Gems, Muffin Quests, Field Supplies, Spirit Aid, Call for Aid, Shaman Skull Quests, The Gnoll Slayer.

## What a player told us must outlive the page

- An override is replaced whole when its page is read again, its note with it. A fact the page does not state lives in
  `scripts/sources/quest-observations/`, or the next rewrite takes it. `tests/questReviewReports.test.mts` holds one test per
  report. How to write one: DATA_REFRESH.md, "The owner's observations store".

## Reading a page again

- A new reading writes new step texts, so ids move and a player's ticks become old steps. Read a page again for a gain the
  player sees, not for tidiness. Of 38 pages read again for vague names, 27 old readings were better.
- "Blank" or "unnamed" in a reading is a weak sign. Compare the boxes of `buildQuestGraph`, old and new, not the step texts:
  the graph fills in what the steps leave out.
- `loss` matches by item name, so it prints LOST for a step whose item only got its right name. Read each such line against
  the new steps.
- The verdicts in `quest-talks.json` are keyed by step id and lapse with it: each new talk needs its verdict.
- Open, the owner's call: `pairSteps` in `questReviewCompare.ts` breaks ties by raw position, so a reading with extra steps
  at the top pairs wrongly (Shaman Epic). Breaking them by relative place fixes it, but a `redecide` then moved step ids on
  13 other pages.
