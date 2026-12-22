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
3. Test the 25 bugs below against our app; fix the ones we have.
4. Respawn timer hygiene (U3), ranged and archery on the meter (U4), "needed from this mob" on the
   con card (U6).
5. W8 "Here".
6. W9 spell scrolls, W10 copy a fight, W11 quest packing list.
7. Mez, charm and calm timers per mob (U1); the debuff-on-me alert naming the cure and who can cast
   it (U2).
8. A turn-ins-to-max-faction calculator; catch-up reading of logs played while the app was closed
   (check first what the archive read already does); small extras: buffs-I-expect set (U5), motes
   per hour (U7), inventory flags (U8), overlay grow direction (U9).
9. A leveling advisor from the player's own history.
10. Native Linux and Mac builds (owner: "I wouldn't mind a native Linux or Mac build"): a plan
    first (the game itself runs under Wine, Proton or CrossOver; Apple signing needs a $99 a year
    developer account; CI runners to test on; a beta label), then the build.

Phone or second screen: owner, "not yet".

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
Queue item 3: test each against our app, fix what we have, mark the result here.

| # | Bug | Result |
| --- | --- | --- |
| 1 | Bow and ranged damage missing from the meter | not tested |
| 2 | Rain spells counted twice | not tested |
| 3 | Cannibalize opens a fight against yourself | not tested |
| 4 | Bonus-XP sentence form; AA potion giving 2 points a level; raid "This week" after the XP-line change | not tested |
| 5 | Selo's fade ("You slow down.") or a shaman HoT firing a slow alert; "slowed by 60%" wording | not tested |
| 6 | Named mobs with titles or renamed ("Innoruuk, Prince of Hate", "The Ghoul Lord", "the" prefixes) | not tested |
| 7 | Respawn learned from two different mobs; a wizard kill starting another named's timer; instance vs open world; an "8.5m" entry | not tested |
| 8 | Breaking one mez on same-named mobs clears all their chips | not tested |
| 9 | Mez duration with upgrades or exaltation rank | not tested |
| 10 | A debuff stuck at 0 s; expired buffs that cannot be dismissed | not tested |
| 11 | Overlay grows while dragged at fractional DPI, or is saved off-screen | not tested |
| 12 | An inventory dump arriving after loot overwrites it; live loot not refreshing Sky | not tested |
| 13 | A truncated or rotated log counts kills twice | not tested |
| 14 | Twin same-named pets: one's death ends your pet's claim | not tested |
| 15 | Sky item for another class not ticked; runes in currency; "+1" items not matched | not tested |
| 16 | Achievements import marking Sky rewards never obtained | not tested |
| 17 | A loot rule duplicating the last entry when several drop; partial counts of many-of items | not tested |
| 18 | Foraged items not seen by quest trackers | not tested |
| 19 | Faction at its most negative worded as "maxed" | not tested |
| 20 | Distillate potions (Elixir of Speed, Clarity) as buffs | not tested |
| 21 | Shaman's own slows and DoTs missing from "on targets" | not tested |
| 22 | Storage places (Shared Bank, Dragon's Hoard, Personal Depot) counted as carried | not tested |
| 23 | Zone or instance names at D1 or higher difficulty | not tested |
| 24 | Window positions or settings reset after an update | not tested |
| 25 | Antivirus flags on the unsigned exe (code signing waits on the owner's Azure secrets) | not tested |
