# Wiki Gaps, and what goes to the wiki

Read this before changing the Wiki Gaps tab, the page text it copies, Publish to wiki, wiki redirects, the import of the
wiki's data pack, or the loot sent to the wiki's drop database.

- How the wiki lays a fact out, and what the log can and cannot give: [WIKI.md](../WIKI.md). Delta, pack compare and import:
  [DATA_REFRESH.md](../DATA_REFRESH.md). Pictures and pasted windows: [screenshots.md](screenshots.md).
- Asks: [gaps-tab.md](../../requirements/gaps-tab.md), [gaps-overlay.md](../../requirements/gaps-overlay.md),
  [drop-db-submit.md](../../requirements/drop-db-submit.md). Measured facts: MEASURED.md, "What the log shows behind Gaps and
  Quests", "Items an NPC hands over for a keyword" and "/loc is in the log".

## The tab

- The sub-tabs are split by kind of edit, and a row's tab is its purpose. One combined Mobs list was built and reverted (owner:
  "Now i go to mob and I'm like 'oh the mob is missing'"). Do not merge them again.
- Difficulty tiers are one place and one item: `+N` folds to the base name everywhere, and a zone is shown without its tier
  (owner: "just show the zone, not +1 +4 whatnot"). Zones are written as the wiki spells them (`shared/gapWikiZone.ts`).
- What the Event log marks as missing is the Gaps module's own decision (`gaps_marks.rs`), never an item lookup's `found`. When
  the two decided apart, the overlay flagged items the tab never listed.
- An unknown item that was only ever destroyed is listed, without a zone (owner). A known one is not looked at.
- Done marks are per viewer and per origin: the dev server and an installed build keep separate marks. A mark clears when the wiki
  data is newer than it (owner: "it should go off TIME"), never because the row went away.
- Days back chooses rows only. Counts and drop rates read the whole log.
- "I have it" is the last inventory export plus loot since. With no export there is no claim: a loot line cannot tell a copy held
  from one sold.
- "Hide uncertain" hides only "may be a player" rows. A near miss or an unsure detail is still a real gap.
- Raise `SAVED_ROWS` when the engine serves a new kind of row an older save cannot hold.
- When an archive and the live log both have a row, the newer side gives its current facts (stock, greeting, role). Before
  reasoning from archive files on disk, ask for the row as the tab shows it: segments sealed before a module existed are read
  again by the running app.
- Index the loot ledger once. A scan of it per row over 500 rows is what made the tab lag, and a fresh array where a memo expects
  the same one costs 400 to 500 ms a visit.
- The Drops tab's line about Loot to the wiki reads no status on purpose: `dropObsStatus()` reads the loot in main, up to 0.9 s on
  a big log.

## Who and what is a gap

- A one-word name may be a player. It is a Mobs row marked "may be a player" until an answered hail, or the same name in the same
  zone 10 or more minutes later; chat, tells, group joins and `/who` prove a player. A con above the level cap proves an NPC
  (`player_level_cap` in `gaps_players.rs`; raise it with an expansion).
- Counting the game's made-up pet names (a G, J, K, L, V, X or Z start, then syllables, ending er, ab, n or tik) as pets was offered to the
  owner and not chosen: a mob could have such a name.
- An NPC's emote can run into its speech (`Froham the Forgotten sighs heavily and says, ...`). Every such line ends its emote in
  " and", and no name does. `gaps_speaker.rs` cuts the name there; without it the emote became a mob.
- A mob page split by zone (`A kobold (Warrens)`) answers for the plain name only in its own zones. Elsewhere the row asks for a
  page titled with the zone, and takes loot only from its own zone (owner: "we shouldn't be pulling in loot from other 'a kobold
  (zone)' to ours"). The zone match is lenient, since wiki zone fields use short forms, and a miss errs toward a row.
- The wiki adds "(quest)" to a quest page when the plain title is taken; it still answers to the game's task name.
- A known quest giver's page that lacks its quest is an update row. Only the giver: a page need not list every quest that mentions
  the NPC.
- A loot group page (`[[Rusty Weapons]]`) stands for its members, as the wiki files them. A page that lists members one by one is
  never a gap by itself: no edits for formatting alone.
- Loot dropped by every mob of the server is left out by a rule. The rule needs main's answer about item pages, so nothing is
  hidden until that has come.
- An Images row is one per name. The file is named after the log's spelling of the mob, never after the page's `|name`. Where
  several pages share a name, the row is for the page of the zone the mob was met in, never another zone's page.
- Forage zones compare by place through the zone table, never by spelling.
- A by-product (an empty bottle back from a combine) is filed, but it is not "crafted" and never enters the pairing of combines.
- A turn-in counts at "You complete the trade with X." An offer left open, handed back or cancelled is none.

## Levels, named and rare

- A `/con` gives a level per mob and zone. Adaptive tiers are left out of a level range: they overlapped the untiered range only
  17 of 28 times, against 163 of 185 for Refined.
- Named and rare spawn are two different facts (`shared/planner/namedVerdict.ts`). A con with "- a rare creature -" proves a rare
  spawn. A con without it never proves a mob is not named: the game never marks a boss, a raid mob or a quest NPC.
- One name can be two mobs (`a death beetle` is plain in Unrest and rare in Nagafen's Lair). Always ask with a zone.
- The game writes some common mobs with no article (`Orc centurion`), so "no article" alone does not mean named.
- A mob that alone drops an item is almost surely named (owner). Plain gear with no stats is left out of that rule.
- Open: the Gear tab's supply estimate does not see the player's own rare cons, because its index is built once from committed data
  (`gearSupply.ts`).

## The page the app writes

- A page holds only what the log or a screenshot gives, with no placeholders and no option lists from the blueprint (owner: "each
  item page has FAR less than that"). The other half of the rule: every fact they give goes on the page, in the form the wiki uses
  (owner: "if we can get it from the screenshots or log we need to put it into the item right?"). Leaving a field out needs a
  reason.
- Never a guess. A count with no zone is not this zone's. `* None` for factions only where the log proves none. Never "no money
  drops" or "no loot": the game prints nothing for a kill with no coin or an empty corpse, and some mobs pay 2 times in 103.
- Drop rates go on the mob's page. A group's rate is the corpses that dropped any member. No rate when drops exceed kills.
- HP and hits come from fights in the plain zone only, joined as medians of the side with more whole fights, and need ten of them.
- A vendor's position comes from the catalog when its page states one point, else from the player's `/loc` beside the hail or con.
  On pages with several points the wiki's own row matched the first point only 113 of 426 times.
- `/loc` points within 20 units are one spot (owner: "100 units is a bit much, should be 20 or so"). A standing NPC's two points
  can still lie 36 to 50 apart and read as two.
- No merchant item list is generated (owner). Stock and what players sold there cannot be told apart, and a quoted price carries
  the player's faction and Charisma. A quoted item the merchant may never stock is pruned by hand.
- A hailed mob's answer is quoted only for merchants, named NPCs and mobs with a role, not a kobold's "Grrrrr. Bark.".
- An item an NPC hands over for a keyword prints no give line. The app pairs it with the talk that came before it
  (`gapNpcGifts.ts`) and says "From your log, check before saving". Trap: a give line's keywords are every short say of the 60 s
  before it, whoever they were said to.
- A quest page follows the wiki's Quest Page Blueprint. What the log cannot fill is `?` or left out. The player's name in an NPC
  line becomes `Soandso`, the wiki's word.
- The log prints no line when a task ends; the last update with its rewards is the end. Several tasks can start in the same second
  as another quest's last step, and that step's talk and rewards stay on the first quest.
- An item handed in at a step is never that step's reward, even when the NPC hands it back and the log says "You have been given".
- A spell page is filled from the install's spell files. Level 254 (AA) and 255 there mean no scroll.
- Temple of Cazic-Thule links `[[Cazic Thule (Zone)|Cazic Thule]]`: the plain title is the god.
- Sales are one item's price: the coin on a loot line covers the whole stack and is divided by its count.
- A recipe's Copy never writes `playercrafted =` with a blank value: pasted, it would erase the page's facts.
- A soldby row can miss a ninth vendor: `sources` keeps no full list, unlike cons and zones.

## Copy and Publish

- Copy reads the live page first, so the player pastes a whole page (owner: "I don't want to be doing surgery on the page if I don't
  have to"). It fills only fields that are empty or `?`, and hands back per field what it could not place. Nothing outside the
  template is touched. A level the log contradicts is offered as "Wiki / Yours", never changed silently.
- One read per click at most, kept 30 minutes, never on render or a timer (owner: "we do not want to hit the wiki so much"). A row
  that knows its page title never searches: a search once gave a Rathe Mountains kobold the Warrens page.
- Offline or free text gives the draft alone, and says so.
- A quest copy only adds. A differing start zone or number is a note; a value the player typed on the row is the only thing that
  replaces one, and it is marked.
- A field the log or the fights estimate is not offered for typing by hand. A typed value counts as answered.
- A captured window of a known item is compared with its page. A line the reader missed is never a difference, and wording alone is
  no update (`No Drop` and `No Trade`).
- Publish writes nothing without a click on a current review: one publish per review, its exact text, the same account, under 30
  minutes. A refusal is never retried; a lost answer reads the page again. It makes new pages and fills empty mob fields; any
  other existing page is refused. The Bot password is only read, never written.
- The wiki asks for text written by people. The app copies structure and the player's own measurements, never prose.

## Not built, and what each needs

- A common mob's location: its points are wherever the player met one. The rule for a roamer's area is the owner's to set.
- An item page that lacks a mob whose page lists the item: it needs its own Copy and the owner's word on the tab.
- `* None` factions on a known mob's empty page: needs the player's own killing blows per known mob.
- A known merchant's stock, or a known item's page that lacks a merchant the log quoted: the stock is served only for merchants the
  wiki lacks, and mixes in what players sold.
- A row saying "the page exists" for a page no data file takes: `wikiPages.json` holds them, and Gaps does not read it.

## Redirects

- A redirect is a fact about the wiki, not about mobs: it counts for every catalog (owner). The cached list becomes `otherNames` on
  the record it lands on, and an alias of a loot group.
- A name with a record of its own is never another record's. Readers fill only free keys.
- Gaps shows a redirect that is more than a respelling as an uncertain row. A wrong redirect is fixed on the wiki.
- Walks over every item use the file's own names, so no page is visited twice.

## The wiki's data pack in our data

- Rules and reasons: DATA_REFRESH.md and `../../audits/2026-11-28-eoz-pack-import.md`.
- Trap: rebuilding mob records from the cache drops the pack's three fields (`class`, `raidZones`, `categoryZones`). Run
  `npx tsx scripts/eoz-import.mts` after it (no requests).
- `lootSets.json` is imported by no screen yet; showing it waits for the owner. It could expand 383 mob drops that name a set.
- Zone aliases are never taken from the pack: `zones.ts` is written by hand. A dozen the pack has and we lack (`kerra`, `northro`,
  `newsebilis`) wait for a review by hand.
- Wurm Egg's page has the icon id `969a`; the parser drops the one letter (`parseIconId`) and reads 969, the pack's own number and
  an egg picture.
- `MOB_ZONE_FIXES` (`scripts/sources/mobPage.ts`) corrects a page's wrong zone. Each row cites a log line and goes once the wiki agrees.

## Loot sent to the drop database

- Every report id hashes the time of the line, and the engine turns the log's clock into a time through the PC's time zone. Whatever
  feeds rows to `dropObs/events.ts` must pass `logZone.ts` first, or a change of zone sends the whole history again.
- An archived segment keeps times in the zone it was read in (`Segment.stampZone`), not today's. Empty means its loot is not sent.
  Without the field, it is read as the zone of the ids already sent. No other tab corrects for this yet.
- `archivedRowsOf` in `history.ts` is keyed by the merged state object. Copy that object before asking and archived rows are taken for
  live ones.

## Joining saved characters and archives

- "All characters" is a view. Nothing of a character's log, archive or save is merged or rewritten for it (owner).
- Refused: folding every character's log in the background. It would read whole logs again while the player plays.
- `mergeGaps.ts mergeRow` has three rules. Served fields (sold items, greeting, role, quest facts) take the newer side, and a missing
  one is not a removal. `suggest`, `zoneTitled` and `viaRedirect` take the newer side even when missing. `maybePlayer` stands only when
  both sides say it.
- A kill's faction amount is a vote of counts (`adjusts`), never "the newer side wins".
- The attached character is joined first, so its spelling and first `/loc` lead. Its served fields are joined once more at the end, so
  its reading stands. Do not simplify this to joining it last.
- Archives of one character add their turn-in counts; characters never add up. Under All characters, a row the attached character
  never turned in keeps another character's turn-in, because the item page needs who takes it; the line says whose it is (`by`).
- A row about a page the wiki has (a quest giver, a redirect, a zone-titled page) must not be closed because the name is known.
  `aboutKnownPage` is the one test, used by main and the tab. Main filters first, so test `withoutNowKnown`.
- Such a row states wiki facts as old as its save. `knownPageRowNow` serves only what today's data still says. It is a copy of
  `gap_index.rs mob_quest_gaps_of`: change both. A zone-titled row still waits for the character's next attach.
- Another character's read that fails is its own state with its own words, never an empty list.
- The saved file of the attached character is left out of the shared cache key. If All characters ever shows that character from its
  file, put it back.

## Saving

- `takeMoved` runs before the write and `restoreMoved` puts it back when the write fails. The other order loses what moved during the
  save.
- Leaving a character and closing the window save, bounded at 2 s. A quit that closes no window (an update's install, a logoff) does not
  save.
