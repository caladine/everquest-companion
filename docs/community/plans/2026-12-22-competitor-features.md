# Features from the 2026-12-22 competitor scan: what we build, what we skip

Source: `../research/2026-12-22-competitors.md` (15 ranked candidates). Owner, 2026-12-22: "See if we
can make our apps have as many (reasonable) features. We don't want random crap though", and "Sure
let's do whatever you think for now and I'll also review later". So the agent picks; the owner reviews
what lands. Every item below is built from our own log, the wiki or the EoZ pack: ideas only from the
other apps, no code from GPL, AGPL, FSL or unlicensed projects.

The bar for "reasonable": it answers a question a player has while playing, from data we already have
or may take, without a new server, account or network flow, and without a second copy of something
the app already does.

Above that bar sits the owner's goal (2026-12-22, RULES.md rules 22 and 23): "I want us to be the #1
app, accurate, efficient, fast, and easy to use but with the option to be as detailed as users want."
Every candidate is judged by it: accuracy first, nothing that slows the log read, launch or a tab
switch, a simple first view with detail behind a "more" toggle or hover, and added onto existing
screens without moving what players use ("Yeah we should try not to change the interface at all
just add on to existing features"); a brand-new feature may get its own screen.

## Build (in this order, at most two at a time, each its own branch)

| # | Feature | Why it passes the bar | Effort |
| --- | --- | --- | --- |
| W1 | Wiki pack drop counts on mobs and loot ("dropped in N of M reports") | allowed data we fetch and do not read yet | small-medium (built on branch `pack-wins-1222`, merged 2026-12-22: worded as a share of reported loot, "Wiki: 30% of 40 reported drops", since the pack's total is reports, not kills; mob page and item page; requirements/drop-db-submit.md) |
| W2 | The wiki's grows-with-upgrades penalty flag in place of our name-list guess | fixes known wrong values | small (built on branch `pack-wins-1222`, merged 2026-12-22: the flag adds to the name list, a window first; requirements/gear-tab-improvements.md 2026-12-22) |
| W3 | The wiki's amplification examples as tests | pins today's donor maths | small (built on branch `pack-wins-1222`, merged 2026-12-22; all agree) |
| W4 | Healing meter: cast heals and procs apart (procs behind a chip), from the spell file | a meter that mixes them misleads healers | small (built on branch `heal-procs-1222`, merged 2026-12-22; requirements/healing-meter.md 2026-12-22) |
| W5 | Fight tips: hit %, swing outcomes (miss, dodge, parry, block, riposte), uptime, spell resists and fizzles, each with a plain fix or tip | measured from the log; the first real data for the deferred Accuracy plan (`2026-12-22-accuracy-procs.md`) | small-medium (built on branch `fight-tips-1222`, merged 2026-12-22: the Combat tab's Outgoing card, second tab "Fight tips"; tips compare with your own last 30 fights, never a fixed bar; each fight's summary keeps its swing record (`own`) for the Accuracy plan; not per hand, the log does not name it; requirements/competitor-quick-wins.md 2026-12-22) |
| W6 | Dungeon crawl timer with a personal best per zone and tier | extends `dungeon-crawl-kills.md`; the log has the start and the reward chest | small (built on branch `crawl-pet-1222`, not merged: the run's clock and the zone and tier's best on the overlay, the Overview line and the runs table, from the runs already kept; requirements/dungeon-crawl-kills.md 2026-12-22) |
| W7 | Pet idle warning (the pet has not swung for 10 s in a fight) | a common, silent DPS loss; pets are a focus of the app | small (built on branch `crawl-pet-1222`, not merged: engine `petIdle` module, a seeded "Pet idle in your fight" alert (banner only until its volume is raised), the delay on the Pet Den; requirements/pets.md 2026-12-22) |
| W8 | "Here": everything your plans need in the zone you are in (epic steps for your classes, Sky items, unlock and key turn-ins, Slayer), switching on zoning | joins data the Quests, Sky, Unlocks and Slayer tabs already hold | medium |
| W9 | Spell scrolls on a mob's loot grouped by the level you can learn them | from the pack, offline | small-medium |
| W10 | Copy a fight as text for game chat or as a Discord table | small, asked for in several apps | small |
| W11 | A packing list ("Bring") for a quest plan, and either/or branches shown as such | extends the Quests Plan; the multi-class route itself mostly exists (Group by zone, route builder) | medium |

## Already have (no new work)

- Zone-to-zone travel routes: the Maps route builder (`2026-12-03-quest-map.md`).
- Raid lockouts: `requirements/raid-targets.md`.
- Faction shortcuts and planners: the Factions tab already goes further than the others.
- Death recap, swing timer, crawl kill counts, heading arrow, crawl mode: the October scan's wins.

## Not now (needs the owner, or too large for its value)

- Phone or second screen (a local server and pairing: sign-off).
- Leveling advisor from your own history; a guided first-run tour with tab toggles: medium, later.
- Any new upload to a server beyond the drop reports; publishing to the wiki from the app.

## Skip (the "random crap")

- An AI assistant inside the app; an MCP server; installing map packs or UI skins into the game
  folder; stream-overlay URL parameters; leaderboards and profiles; spreadsheets exports of builds.

## The queue (owner, 2026-12-22: "Queue it all and do it all")

The owner approved everything proposed in this plan and in the user-asks scan below. Order of work;
each item lands on its own branch and adds onto existing screens (RULES.md rule 23). Status: queued,
except W1 to W5 (built and merged) and W6 and W7 (in progress).

1. Fix-ups: amplification donors use `shared/planner/rules.ts` `slotFits` and `socketedClasses`
   instead of their own class narrowing; clicky heals as their own category beside casts and procs;
   the heal overlay gets its own chips. Built on branch `fixups-1222` (2026-12-22, not merged): the
   Donor box leaves out donors that share no slot, the class marking reads the planner's rule;
   "+ Clicks" beside "+ Procs" on the Combat tab, fed by the held instant clickies the engine had
   not been sent since JOS-499; the heal overlay's own "Count in" row; and fight tips cut to one
   short line each, the reason on the hover (owner: "it's very wordy"). Requirements rows in
   `expansions-era.md`, `healing-meter.md` and `competitor-quick-wins.md`.
2. A reuse review (RULES.md rule 21) of the 2026-12-22 merges.
3. Test the 25 bugs below against our app; fix the ones we have. Done on branch `bugs25-1222` (results in the
   table below).
4. Respawn timer hygiene (U3), ranged and archery on the meter (U4), "needed from this mob" on the
   con card (U6). Done on branch `item4-1222`: a Dungeon Crawl's gaps and clocks go at its completion line,
   "Start over" in the respawn edit dialog, the two-mobs case tested (requirements/respawn-first-sight.md);
   the con card's "Needed:" line from the Quests plan, the epic keep list, Sky Targets and the wish list,
   detail on hover (requirements/con-card-standing.md). U4 was already done (bug 1). Unlocks and Slayer
   are not drops (class unlocks are Sky rewards, race unlocks faction, Slayer kills), so they add no line.
5. W8 "Here": built 2026-12-22 on branch `here-1222` as the Overview card "Needed here" (requirements/overview.md); the Zone & loot overlay option is not built.
6. W9 spell scrolls, W10 copy a fight, W11 quest packing list. Built on branch `item6-1222` (2026-12-22, not merged):
   W9 a "Spell scrolls (N)" fold on the mob page's Drops, the Maps tab's Drops by mob and Loot here's Notable drops
   (requirements/loot-place.md; not the Zone & loot overlay, which has no spell data, nor the Loot tab, which lists
   your own loot); W10 "One line for game chat" and "Table for Discord" beside the Combat fight card's copy icon
   (requirements/competitor-quick-wins.md); W11 a "Bring" fold on the Plan by zone, and with Optional steps on the
   way not picked marked "or" and left out of the counts (requirements/quests.md).
7. Mez, charm and calm timers per mob (U1); the debuff-on-me alert naming the cure and who can cast
   it (U2). Built 2026-12-22 on branch `item7-1222` (requirements/buff-tracking.md): the per-mob rows
   already existed on the debuffs overlay; new are the seeded "Mez or root ending" and "Calm ending"
   warnings (6 s early, banner only; charm left out, its break is random), and the seeded "Debuffed"
   alert from the engine's new `debuffed` module, with its choices on the Buffs tab.
8. A turn-ins-to-max-faction calculator; catch-up reading of logs played while the app was closed
   (check first what the archive read already does); small extras: buffs-I-expect set (U5), motes
   per hour (U7), inventory flags (U8), overlay grow direction (U9). Built on branch `item8-1222` (2026-12-22, not
   merged): the Faction Planner's "To <rung>" buttons and the Marl Kastane loop as a reported Truespirit repeat
   (requirements/faction-tab.md); catch-up reading already works, proved by the engine's checkpoint tests
   (requirements/engine-checkpoint.md); a per-character expect pin on "Show checked buffs when missing"
   (buff-tracking.md); a Potency row on the XP overlay (xp-overlay.md); "Could merge stacks" and "No plan needs it" on
   the Inventory tab (inventory.md); grow up or down for the con card and stat line, and a drag kept on screen in whole
   pixels (overlay-reset.md).
9. A leveling advisor from the player's own history. Built on branch `item9-1222` (2026-12-22, not merged):
   a "Where next" list over Maps > Where to level: the zones the player leveled in at the level and 2
   either side, ranked by their own measured levels per hour (solo and group apart, small samples
   last, beside their usual), then the wiki's zones they have not leveled in there, marked "untried";
   kills per hour and XP per kill on the hover (`shared/levelingAdvisor.ts`, the Guide's own rows).
   Requirements row in `leveling-zones.md`.
10. Native Linux and Mac builds (owner: "I wouldn't mind a native Linux or Mac build"): a plan
    first (the game itself runs under Wine, Proton or CrossOver; Apple signing needs a $99 a year
    developer account; CI runners to test on; a beta label), then the build. Plan written
    2026-12-22: [2026-12-22-linux-mac.md](2026-12-22-linux-mac.md) (Linux first; waits on its owner
    questions).

Phone or second screen: owner, "not yet".

### Owner picks Q25 to Q33 (owner, 2026-12-22: "Go with your recommendations for as many as you can")

The questions the queue's builds ended with, answered with the agent's recommendation. Built on branch `picks-1222`
(not merged); each has its row in the requirements file named.

| Q | Decision | Where |
| --- | --- | --- |
| Q25 | A `- Group` / `- Solo` zone line is a raid instance, not a Dungeon Crawl: respawn timers show and learn there (place `raid +N`); crawls stay excluded by the completion line | built, `respawn-first-sight.md` |
| Q26 | The con card's "Needed:" line keeps epic drops by default (no switch) | decided, `con-card-standing.md` |
| Q27 | "Start over" in the respawn edit dialog does not hide old gaps on the Gaps tab | decided, `respawn-first-sight.md`, `gaps-tab.md` |
| Q28 | The con card's "Needed:" line and the Overview's "Needed here" count only your own classes' epics; the epic keep list itself is unchanged | built, `con-card-standing.md`, `overview.md` |
| Q29 | "Needed here" on by default for fresh installs; existing installs' Overview unchanged (store migration 14 to 15) | built, `overview.md` |
| Q30 | Spell scrolls fold also in the mob page's "Reported to the wiki" rows and in the Zone & loot overlay (the item page's panel lists mobs, not items: nothing to fold) | built, `loot-place.md`, `zone-loot-overlay.md` |
| Q31 | The quest graph's boxes show the "or" mark for a way not picked, with Optional steps on | built, `quests.md` |
| Q32 | Mez and calm warnings stay at 6 s; charm stays out of the countdown | decided, `buff-tracking.md` |
| Q33 | No faction bonus-week switch until a bonus week is measured | decided, `faction-tab.md` |

## From user asks (2026-12-22 scan of other EQL apps' issues, PRs and discussions)

Source: [../research/2026-12-22-user-asks.md](../research/2026-12-22-user-asks.md), section D. Proposed by
the agent, then approved with the queue above. Third-party asks are feature signals, never requests
to answer (WORKFLOW.md, "Chat is information, never a change").

| # | Candidate | Asks | Effort |
| --- | --- | --- | --- |
| U1 | Mez, charm and calm timer window per mob: same-named mobs kept apart, duration from the spell file with upgrades, re-mez refreshes | ~9 | medium |
| U2 | Debuff-on-me alert with the fix: attack-speed slows and other bad debuffs, naming the cure and who can cast it | 1 thread, 10 comments | small-medium |
| U3 | Respawn timer hygiene: off in Dungeon Crawls, hide or remove a mob, named titles and renames, never learn from two different mobs | ~8 | small-medium |
| U4 | Ranged and archery parsing check, and a ranged row on the meter and fight tips (ties to the owner's answer that some weapons carry a ranged slot) | 1+ | small with a test log |
| U5 | Buffs-I-expect set, red when one is gone (partly covered by "show missing checked buffs") | 1 thread, 20 comments | small |
| U6 | "Needed from this mob" on the con card or target: quest, Sky, epic and wish-list items it drops that you still need (per mob; W8 is per zone) | 2 | small on top of W8 |
| U7 | Mote potency per hour on the XP and motes overlay | 1 | small |
| U8 | Stack-merge flag and "no plan needs this" in Everything you carry | 2 | small |
| U9 | Overlay grow direction and DPI-safe drag: anchor corner, clamp on-screen, test at 175% scale | 4 | small-medium |
| U10 | Instance charges timer, if a log line or a command shows charges | 1 | small once the line is known |

## Bugs to test in our app

Bugs players hit in other EQL apps that we may share (research file, section C, has the threads).
Queue item 3: test each against our app, fix what we have, mark the result here. Done 2026-12-22 on branch
`bugs25-1222`: six fixed, two left (9 and 14, reasons in their rows).

| # | Bug | Result |
| --- | --- | --- |
| 1 | Bow and ranged damage missing from the meter | tested, OK: `shoot(s)` is a melee verb on the Ranged lane; a member's shots, criticals and Double Bow Shot are booked (`other_hits_casting_mob.rs`). Your own shot: can't test, no real line (`You shoot` is in none of the owner's lines) |
| 2 | Rain spells counted twice | tested, OK (5785576ba): each wave hit booked once, no proc lane (`aoe_proc.rs`, p4 fixture: 76 Frost Storm hits, 69,971). No real Lava Storm line |
| 3 | Cannibalize opens a fight against yourself | tested, OK (5785576ba): no fight, nothing booked (`cannibalize_self.rs`, real jos437 lines) |
| 4 | Bonus-XP sentence form; AA potion giving 2 points a level; raid "This week" after the XP-line change | tested, OK (existing tests): the bonus form parses (eqlog `lib.rs`, dc-sebilis fixture); `gained 2 ability point(s)` is one AA line with 2 points (aaPace); "This week" reads kills and lockouts, never XP text (bossWeekClears) |
| 5 | Selo's fade ("You slow down.") or a shaman HoT firing a slow alert; "slowed by 60%" wording | fixed in e12bd1475: no slow alert fires on a landing and nothing reads "slowed by N%", but Selo's wear-off `You slow down.` (the slows' landing too) left a bard's Selo's row at 0 s; it now clears Selo's when you hold it (`selo_fade.rs`). The sentence is the spell file's; no real log line |
| 6 | Named mobs with titles or renamed ("Innoruuk, Prince of Hate", "The Ghoul Lord", "the" prefixes) | fixed in eb2010dec: comma titles and articles were fine (`Innoruuk, the Prince of Hate` parses whole). Renamed: Hoptor Thaggelum's deaths never met The Ghoul Lord's 9 min floor (MEASURED.md); the floor now also sits under a |name parenthetical a wiki redirect confirms (one page today) |
| 7 | Respawn learned from two different mobs; a wizard kill starting another named's timer; instance vs open world; an "8.5m" entry | tested, OK: exact-name sightings only, gaps under 60 s refused, instance and open world keep their own clocks (existing tests); `8.5m` reads 510 s (5785576ba) |
| 8 | Breaking one mez on same-named mobs clears all their chips | tested, OK in part (afa6a86e0): one twin waking leaves the other held (same-second landings). Two single mezzes on same-named mobs in different seconds are one row (the log names no instance, `buff_rounds.rs`), so the first wear-off ends it: inherent, not changed |
| 9 | Mez duration with upgrades or exaltation rank | have it in part, not changed: crowd control grows 5% a rank (the wiki's "+5-10%?", the conservative end by design); Dazzle IV ran 136 s against a 115 s floor (w63 fixture), so the bar reads short until one clean cycle is learned. A new rate needs more measured cycles |
| 10 | A debuff stuck at 0 s; expired buffs that cannot be dismissed | tested, OK (existing tests): mob debuffs and calms are culled past duration plus grace; dismiss works on an unlocked window. The one stuck row was Selo's (row 5), fixed |
| 11 | Overlay grows while dragged at fractional DPI, or is saved off-screen | can't test here: off-screen is covered (displayFit: unplugged monitor, no display, larger display). Growth while dragged needs a manual drag on a 175% display; the app sets no bounds during a drag |
| 12 | An inventory dump arriving after loot overwrites it; live loot not refreshing Sky | tested, OK (existing tests): an older export never wins over later loot (each is dated by its own time); Sky refreshes on live loot. By design (owner, 2026-12-06) live loot counts only once an export exists |
| 13 | A truncated or rotated log counts kills twice | fixed in c970a1a5c and d1d45ed52: a log trimmed while running resumes after the bytes last read instead of re-reading from byte 0 (`tail_oracle.rs`, real dc-sebilis kills) |
| 14 | Twin same-named pets: one's death ends your pet's claim | have it, not fixed (large): pets are tracked by name, so a group mate's live pet with your pet's name is taken for yours and its death can retire yours. Two live same-named pets need a design change (the leader-line refusal is pinned by `ally_pet_reused_name.rs`). Owner 2026-12-22, Q23 "sure": built on branch `pets-twin-1222` (not merged): the leader line now records a second pet of that name, its lines book on a "yours or <owner>'s" row, a death of the name keeps your claim until a first-person line ties the survivor (agent/areas/combat.md "Pet crediting", requirements/pet-rules.md) |
| 15 | Sky item for another class not ticked; runes in currency; "+1" items not matched | tested, OK (existing tests): rewards match across classes, +N folds to its base, runes count from the currency ledger |
| 16 | Achievements import marking Sky rewards never obtained | tested, OK (existing tests): a granted class's server-marked rows are class-unlock evidence only (achievementInference) |
| 17 | A loot rule duplicating the last entry when several drop; partial counts of many-of items | fixed in c699530bb: several loots of one item in one push all said the final count; each now says the count right after itself (real Bone Chips lines). Stack counts were fine |
| 18 | Foraged items not seen by quest trackers | fixed in b61ed46e4: a forage or catch after the export counts one toward the held count (a floor, like a combine), and the step's From your log line names foraged and fished. The log-only count source still reads loot only |
| 19 | Faction at its most negative worded as "maxed" | tested, OK (existing tests): `could not possibly get any worse` is the -2000 floor; "maxed" only at the top |
| 20 | Distillate potions (Elixir of Speed, Clarity) as buffs | can't test: no real Elixir or Distillate line. By the spell file, Elixir of Speed would show; Clarity, Healing and Replenishment would not (their landing sentence is shared with other spells) |
| 21 | Shaman's own slows and DoTs missing from "on targets" | tested, OK (5785576ba): your Togor's Insects and Venom of the Snake open counting debuff rows on the mob (`slow_on_target.rs`, real w69 lines). No real Turgur's Insects line |
| 22 | Storage places (Shared Bank, Dragon's Hoard, Personal Depot) counted as carried | tested, OK; label fixed in cf773819b: Shared Bank, Depot and Hoard are never carried; Gear filed a Hoard copy as Unfiled, now Dragon's Hoard |
| 23 | Zone or instance names at D1 or higher difficulty | tested, OK (existing tests): the game writes difficulty as `Zone N (Adjective)`; no `D1` line exists |
| 24 | Window positions or settings reset after an update | tested, OK (existing tests): settings and window bounds live in a folder no version changes; a newer store is never rewritten |
| 25 | Antivirus flags on the unsigned exe (code signing waits on the owner's Azure secrets) | can't test in code: signing is wired and waits on the six Azure secrets (RELEASING.md) |

## Later answers (2026-12-22)

- Q42, Best in slot donor suggestions: dropped (owner: "hmm, sure drop it"). The maths showed a
  weapon's own exaltation is its best damage donor whenever it is the best-ratio weapon you can wield;
  mixing donors is a small stats or dual-wield case. The Donor picker and item window still show any
  donor's numbers.
- Q23, two live pets with the same name: approved (owner: "uh sure"); built on its own branch.
  Merged 2026-12-22 and shipped in 0.1.83. Owner afterwards: "The likleyhood of 2 pets both doing damage at
  the same time with the same name is unlikely"; it changes nothing outside that case, so it stays. The
  agent's picks stand: the shared row reads "Pet (X) - yours or <Owner>'s" (hidden in You scope), and pet
  idle stays silent for a twinned name (the app cannot tell whose pet swings).
- Q41, the item page's wiki drops folded into "who drops it": approved (owner: "sure as long as we
  can get it looking clean"); built on its own branch with before/after screenshots.
- Testing gap found by the owner (2026-12-22): picking an archived fight in the Combat history did
  nothing (fight ids from the log archive, `arch:<segment>:e<n>`, failed the fight-selection check;
  fixed in c7fa6ffe5). No test log had an archive, so no test picked an archived fight. Queued: add a
  log archive to the standard e2e setup so every screen that reads archived logs (Combat history,
  Loot, Mobs, Leveling) is tested with archived data.
