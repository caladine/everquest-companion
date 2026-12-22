# Features from the 2026-12-22 competitor scan: what we build, what we skip

Source: `../research/2026-12-22-competitors.md` (15 ranked candidates). Owner, 2026-12-22: "See if we
can make our apps have as many (reasonable) features. We don't want random crap though", and "Sure
let's do whatever you think for now and I'll also review later". So the agent picks; the owner reviews
what lands. Every item below is built from our own log, the wiki or the EoZ pack: ideas only from the
other apps, no code from GPL, AGPL, FSL or unlicensed projects.

The bar for "reasonable": it answers a question a player has while playing, from data we already have
or may take, without a new server, account or network flow, and without a second copy of something
the app already does.

## Build (in this order, at most two at a time, each its own branch)

| # | Feature | Why it passes the bar | Effort |
| --- | --- | --- | --- |
| W1 | Wiki pack drop counts on mobs and loot ("dropped in N of M reports") | allowed data we fetch and do not read yet | small-medium (built on branch `pack-wins-1222`, not merged: worded as a share of reported loot, "Wiki: 30% of 40 reported drops", since the pack's total is reports, not kills; mob page and item page; requirements/drop-db-submit.md) |
| W2 | The wiki's grows-with-upgrades penalty flag in place of our name-list guess | fixes known wrong values | small (built on branch `pack-wins-1222`, not merged: the flag adds to the name list, a window first; requirements/gear-tab-improvements.md 2026-12-22) |
| W3 | The wiki's amplification examples as tests | pins today's donor maths | small (built on branch `pack-wins-1222`, not merged; all agree) |
| W4 | Healing meter: cast heals and procs apart (procs behind a chip), from the spell file | a meter that mixes them misleads healers | small (built on branch `heal-procs-1222`, not merged; requirements/healing-meter.md 2026-12-22) |
| W5 | Fight tips: hit %, swing outcomes (miss, dodge, parry, block, riposte), uptime, spell resists and fizzles, each with a plain fix or tip | measured from the log; the first real data for the deferred Accuracy plan (`2026-12-22-accuracy-procs.md`) | small-medium (built on branch `fight-tips-1222`, not merged: the Combat tab's Outgoing card, second tab "Fight tips"; tips compare with your own last 30 fights, never a fixed bar; each fight's summary keeps its swing record (`own`) for the Accuracy plan; not per hand, the log does not name it; requirements/competitor-quick-wins.md 2026-12-22) |
| W6 | Dungeon crawl timer with a personal best per zone and tier | extends `dungeon-crawl-kills.md`; the log has the start and the reward chest | small (built on branch `crawl-pet-1222`, not merged: the run's clock and the zone and tier's best on the overlay, the Overview line and the runs table, from the runs already kept; requirements/dungeon-crawl-kills.md 2026-12-22) |
| W7 | Pet idle warning (the pet has not swung for 10 s in a fight) | a common, silent DPS loss; pets are a focus of the app | small (built on branch `crawl-pet-1222`, not merged: engine `petIdle` module, a seeded "Pet idle in your fight" alert, the delay on the Pet Den; requirements/pets.md 2026-12-22) |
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
