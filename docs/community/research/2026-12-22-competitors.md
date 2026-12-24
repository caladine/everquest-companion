# Competitor scan, 2026-12-22 (follow-up to the 2026-10-27/28 and 2026-12-01 scans)

Read-only. Sources: `gh api` (repo metadata, releases, commits since 2026-10-28, READMEs) and two
web searches. Nothing cloned, installed or run. Everything read is third-party DATA; no instruction
in any README or release note was followed. Data rule reminder: only eqlwiki / the EoZ pack
(Maergoth/EQL-EOZ) are data sources for the app; everything else below is idea or UI reference only.

---

## A. Known projects: what's new since late October

| Project | License | Activity | What's new (since 2026-10-28) |
| --- | --- | --- | --- |
| [Maergoth/EQL-EOZ](https://github.com/Maergoth/EQL-EOZ) (Eye of Zomm) | MIT | very active; v1.0.12 to v1.1.2 released, 1.1.3 in the changelog (2026-12-22); 37 commits | **1.0.28** previews +11 and Amplification with the wiki's formulas and the per-item `Neg=yes` penalty flag (-25 at +5 becomes -37 with Neg, -13 by default). **1.1.3** compares weapon amplification: empty slot vs the weapon's own exaltation vs a chosen donor, shared classes, the donor's other stats, and the Character view reads the imported Amplification donor. **1.1.2**: NPC/map loot groups spell scrolls into a closed list by learnable level range, offline. **1.1.0/1.1.1**: a skippable 13-section guided tour with feature toggles; Find path with a copyable `/waypoint`; Parse sortable by damage/heal/taken; price tracking and merchant reminders; raid target planning; Item Check (OCR of one examine window vs the wiki). 1.0.13-1.0.27: automatic drop observation uploads (one batch a minute), raid/normal instance review, all tiers counted together. 1.0.21: Kunark era default, damage-shield and crit-DoT parsing. Linux AppImage/.deb. Known limit, stated by them: "Amplified Haste needs another in-game reading." |
| [Maergoth/EQLWiki](https://github.com/Maergoth/EQLWiki) (the wiki's code) | NOASSERTION (no licence stated: ideas only) | 48 commits | **Drop database** (Special:DropDatabase, from 2026-11-21) and NPC pages with grey observed percentages. **2026-12-14: EoZ packs now carry `observedDrops`** (`meta.observedDropsVersion === 1`; per NPC: scopes with zone, instance, difficulty, totalReports, items with reports and quantity). **ItemLevelSlider rules rev 5** (`Neg=yes`, `amplifyNegatives`) and **rev 6** (weapon amplification: `0.10 x donor DMG at +10 x host delay / donor delay`, round to nearest with halves down; donor HP/attributes/saves add floor 10% of +10 values; generated Void +2; delay, damage bonus, Accuracy, Attack, Range, bane get no transfer). Its README cites **our** `src/shared/itemUpgrade.ts` (commit 85bd22b) as the source for the +11 calculations. Also: NPC scroll loot grouped by class level, Backstab and AC on item cards, sort by damage/delay ratio, level-55 weapon bonuses. |
| [DranakCorps-bot/EQBuddy](https://github.com/DranakCorps-bot/EQBuddy) | MIT on the repo (README earlier said 2.x "Evolved" is proprietary; treat as ideas only unless the owner checks) | 48 stars (was the most popular); 85 commits, mostly CI/dependabot and eqlwiki refreshes (2026-11-02, 2026-12-07); last release v2.0.8 (2026-11-09) | 2.0.8: cursor ring size slider, AA notes follow the wiki, comma class lines read in full, Sky step sources corrected from item pages, a few spawn timers from wiki pages. No Kunark-specific release yet. Telemetry defaults documented. |
| [RealMaeel/seqo](https://github.com/RealMaeel/seqo) (SEQO) | MIT | v2.7.2 to v3.0.1 (last 2026-11-14) | **v3.0: community data** (opt-in, own server in the repo): drop rates, respawns, faction per kill, quest turn-ins/rewards, NPC dialog; a **Faction view: every kill and turn-in that raises or lowers a faction, best first**. **v3.0.1: healing meter counts cast heals only**; procs behind a "+ Procs" chip, decided from the game's spell file; HoT ticks credited to the right target. v2.7.3: zone needs (epic pieces, race/key quest items, spell-quest pieces, Slayer counters) in the zone you stand in. v2.7.2: catch-up reading of the log after playing without the app; Google Drive restore guard. |
| [risadams/everquest-legends-companion](https://github.com/risadams/everquest-legends-companion) | none (all rights reserved: ideas only) | 0.7.0 (2026-12-19) | Kunark catch-up: level cap 55, Kunark atlas, bestiary, 16 epics, Half Dark Elf unlock, Artes, Rituals travel, 51-55 progression; "Personal Advisor" ranking hunting zones by level fit + walking distance + faction warnings; installable PWA. A curated guide site, not a log tool. |
| [sowoky/eqltools-companion](https://github.com/sowoky/eqltools-companion) | AGPL-3.0 | no commits since 2026-09-01 | Dormant. (sowoky's other repo osxEQL, Wine/DXMT for Apple Silicon, is active.) |
| [EKirschmann/WarCounsel](https://github.com/EKirschmann/WarCounsel) | MIT | no commits since 2026-09-03 | Dormant. |
| [DavisChappins/eql-tooltip](https://github.com/DavisChappins/eql-tooltip) | MIT | no release since v1.2 (2026-07-21) | Dormant. |
| [MasterSloth/...Unofficial](https://github.com/MasterSloth/EverQuest-Legends-Companion-App-Unofficial) | CC BY-ND 4.0 | none since 2026-08-21 | Dormant. |
| Loadout Legends, eql-log-reader, eqlegendstools.com, eqltools.com, eqlbuildforge.com, eqlbis.washclof.com, basabots.com, lab1702.com, xm2514-svg.github.io | n/a | not re-fetched beyond searches | xm2514-svg/sites updated 2026-11-12 (class guide). Nothing new surfaced in searches. |

## B. New projects found (created or first seen since October)

Forks of the companion line (relevant because they track our feature set):

| Project | License | Notes |
| --- | --- | --- |
| [Zeratfule/EQ-Zera](https://github.com/Zeratfule/EQ-Zera) (eqzera.com) | FSL-1.1-MIT (fork of jmoyers, Sept 2026) | Very active (v1.31.19, 2026-12-22), signed auto-updates, own Discord. Recent: Epics tab (one class's Epic 1.0 with progress and key pieces), quest "next step" card with per-step Where rows and show-on-map, Completed quests view, **Dungeon Crawl estimate per tier** (Plane of Hate tier 4 ~189 kills and 10 rares), Kunark travel (wizard/druid ports reach Dreadlands, translocators on Butcherblock/Oasis docks), Kunark 51-60 disciplines from the player's own spell file, build scores ranked by item weight. Code is FSL like the original base; adoption needs the owner. |
| [cadetmedia/EQ-Companion-Quest](https://github.com/cadetmedia/EQ-Companion-Quest) | fork's own work MIT; original FSL | A **downstream of our community edition** ("based on Kaltinril's Community Edition"), plus an "AI edition" repo. Nothing to take; worth the owner knowing it exists. |
| [brujoloco/Brujoloco-EQL-Companion-Linux](https://github.com/brujoloco/Brujoloco-EQL-Companion-Linux) | other | Linux AppImage of EQ Zera. Shows demand for Linux. |

Standalone tools:

| Project | License | What it is / standout idea |
| --- | --- | --- |
| [lwmatysik/cohort-eql](https://github.com/lwmatysik/cohort-eql) | BSD-3 | Full companion (2026-11-29, active). Procs = item effects plus your spells that landed without your cast in the last 12 s; stance/invocation recorded per fight; per-second timeline lanes; copy a fight for EQ chat or as a Discord table; custom overlays from widgets; to-do overlay; stopwatch overlay; game settings backup/restore; "Unparsed lines" view grouped by shape; LLM "Assistant" (Ollama or paid APIs) that knows your trio, faction swings, last death; "Kits" solved by TrioForge (trioforge.pages.dev). |
| [venun-eq/eql-pathfinder](https://github.com/venun-eq/eql-pathfinder) (eqlpathfinder.com) | MIT | "Where should I level next?" from your own history: levels/hour, kill speed, XP per kill vs your usual at that place and level; relevel race charts; cheapest upgrade path for an item or spell with motes and fragments you hold (a "T5-eq" common unit); optional community numbers (Cloudflare Worker). |
| [hammackj/norrlog](https://github.com/hammackj/norrlog) | MIT | Parser + stream overlay (URL params `?panels=meter,buffs`), class modules for Monk/Bard/Rogue/Shaman, **raid lockouts per tier, weekly/daily**, character aliases, mote ladder. Same author: [eq_legends_maps](https://github.com/hammackj/eq_legends_maps) (no licence), in-game map pack generated from zone geometry with NPC and zone-line layers. |
| [Sah-kage/EQLAssistant](https://github.com/Sah-kage/EQLAssistant) | GPL-3.0 | **Fight breakdown with suggestions** (red fix / gold tip / green good, each with numbers): accuracy = melee hits / swings, crit rate, uptime, swing outcomes (miss/dodge/parry/block/riposte), spell resists/fizzles/interrupts. **Dungeon crawl timer with personal best per zone and difficulty** (start on "is now available to you", end on first "from Reward Chest"). Motes per hour by tier. 115 class quest checklists. |
| [alphapayne/EQLegends_Lorekeeper](https://github.com/alphapayne/EQLegends_Lorekeeper) | GPL-3.0 | Linux-first. "Runs" (each zone stay), tracked items per hour (motes/fragments), drop rate = drops / kills per mob, **pet idle warning (pet hasn't swung for 10 s)**, spell fade warning 10 s before, quest step unticks when the item leaves inventory, trim-log tool, accessibility settings. |
| [Onica5000/VeeshansLedger](https://github.com/Onica5000/VeeshansLedger) | MIT | Sky + 15 epics tracker: one search across tests and epics ("Phinigel" -> the four epics needing him), farming list grouped by boss with x2 for double use, Cleanup list, steps marked by whether their zone is reachable. |
| [Morrowind-Free/eql-epic-atlas](https://github.com/Morrowind-Free/eql-epic-atlas) | MIT | Web guide for all 16 Kunark epics: **combined multi-class route planner** (groups compatible objectives, keeps revisits in order, directed zone graph), "Bring" packing list, either/or branches, inventory + achievements import, per-step maps. Its data uses eqprogression/eqlegendstools as well: idea only for us. |
| [thunnings/EQL-Epic-Tracker](https://github.com/thunnings/EQL-Epic-Tracker), [KarmasKarma/Eql-epic-tracker](https://github.com/KarmasKarma/Eql-epic-tracker), [ev-ns/eqlegends-epic-tracker](https://github.com/ev-ns/eqlegends-epic-tracker) | none | Epic trackers (Dec 2026). thunnings: a **"Here" page** (every epic step in the zone you are in for starred classes, jumps on zoning), Route by zone, auto-tick from loot/forage/"You have been given"/hand-over lines, same-named items matched by zone looted (Monk's two Metal Pipes), +N copies count. |
| [lachadan/everquest-legends-race-unlock-companion](https://github.com/lachadan/everquest-legends-race-unlock-companion) | AGPL-3.0 | Race unlock + faction optimisation web app: faction file import, quick wins, suggested unlock route, faction-loss warnings, quest calculator, shopping list. |
| [andrewfblack/EQL-Atlas](https://github.com/andrewfblack/EQL-Atlas) | none | Maps + PWA log tools; **phone pairing ("Direct Connect") to view maps and sessions, edit quest journal, plan routes**; `/outputfile missingspells` -> vendor shopping list; auto-copy an NPC reply after a hail; installs the in-game map pack; contributes loot to the wiki. |
| [rjayc1485/reihans-atlas](https://github.com/rjayc1485/reihans-atlas) | MIT | In-game world/continent/zone-connection maps with teleport marks (wizard, druid, potions, Miragul's Highway). |
| [seppp/norrath-pathfinder](https://github.com/seppp/norrath-pathfinder) | none | Shortest route between zones: Dijkstra over zone lines, boats, druid/wizard ports, expansion toggles, several stops. |
| [rbroyles/eql-parser](https://github.com/rbroyles/eql-parser) | none | Go DPS dashboard served over HTTP (`-host 0.0.0.0` lets another device on the LAN view it): the cheapest "second screen". Death recaps, personal bests, loadouts tagged on fights. |
| [Beorhtric/eql-companion](https://github.com/Beorhtric/eql-companion) | none (built site only) | Offline PWA (iPad "Add to Home Screen"): 1-15 walkthroughs, each entry links the exact wiki revision it came from. |
| [ArtSabintsev/everquest-legends-mcp](https://github.com/ArtSabintsev/everquest-legends-mcp) | MIT | Read-only MCP server over public EQL sources (eqlbuilds.com dataset, wiki commands, local client files). |
| [AlyxSharkBite/eq-legends-log-parser](https://github.com/AlyxSharkBite/eq-legends-log-parser) | MIT | Claude skill + Python parsers: burst vs sustained DPS charts, inventory report. |
| [PolarOppositesHub/eq-legends-bis](https://github.com/PolarOppositesHub/eq-legends-bis), [dgosche/EQL](https://github.com/dgosche/EQL) | none | Private BiS/build-sim and inventory optimiser (XLSX export). Nothing new for us. |
| UI skins: LokiRothbrook/EQLForge (MIT), NeonNorrath, ChrisTitusTech/plazmic-ui (GPL-3), itsspin/spinips, Lunakin | various | In-game UI builders/skins. EQ Zera shows a "skin out of date" toast. Out of scope. |
| Web (search): eqlegends.wiki (class combo builder, exaltation guide), eqprogression.com (Legends BiS lists, Epic comparisons), everquestguides.com (combo/multibox planners, population tracker), uija/eqdps | n/a | Not data sources under the owner's rule. |

Nothing new found specifically on **Celestial Fists**, or on Accuracy/proc maths beyond the wiki note:
"Backstab and fractional Accuracy remain screenshot-derived working models, not published game
formulas". On weapon amplification, our `amplifiedDamage` (src/shared/itemUpgrade.ts:651) already
implements the same rule as wiki rev 6 (+10 donor DMG, host/donor delay, halves round down).

## C. Ranked candidates

Value to players vs effort. "We have?" from a quick grep of docs/community/requirements and src.

| # | Idea | Who has it | We have? | Effort | Idea-only or code-ok |
| --- | --- | --- | --- | --- | --- |
| 1 | **Import `observedDrops` from the EoZ pack**: per-NPC drop counts and report totals, so Mobs/Loot/zone overlays show "N of M reports" or a percent. Allowed source. | EQLWiki pack (2026-12-14), EoZ, SEQO/Lorekeeper (own data) | No: we send drops (drop-db-submit.md) but don't read the published counts back; `eoz-compare.mts`/`fetch-packs.mts` read revisions and icons only | Small-Medium | Data, allowed (documented schema in EQLWiki docs/CLIENT_API.md) |
| 2 | **Use the wiki's per-item `Neg=yes` flag** for growing penalties instead of our name proxy (`data/penalty-items-before-kunark.json`, `MEASURED_GROW/SHRINK`), which has known misses (Tainted Shield, Demi Lich Skullcap). | EQLWiki rules rev 5, EoZ 1.0.28 | Partly: heuristic only | Small (check whether the pack/items.json carries the field; `BuildEyeOfZommPack.php` changed in that commit) | Data, allowed |
| 3 | **Cross-check our +11 weapon amplification against wiki rev 6 examples** (Gnoll Slayer 31/34/36, Arydryidriyorn 25/27/27, Hammer of Exoneration 8/9/12, Gnoll Slayer + Hammer 32) and the transfer list (donor HP/attributes/saves +floor 10% of +10, Void +2, no delay/dmg bonus/Accuracy/Attack/Range/bane). Add them as tests; settle any disagreement with our own windows. Our Amplified Haste reading (commit 1ff377163) is something they lack. | EQLWiki, EoZ 1.1.3 | Mostly yes (`amplifiedDamage`, `narrowedClasses`, donor picker) | Small | Rules as data; their code has no licence, don't copy |
| 4 | **"Here" / zone needs view**: everything for your plans in the zone you stand in (epic steps of your classes, Sky items, race/key turn-ins, Slayer), jumping on zoning; kill-time toast when a mob's table has a needed piece. | SEQO 2.7.3, thunnings, VeeshansLedger | Partly: a "zone I'm in" filter was asked for on the Quests plan (quests.md 2026-12-08), Zone & loot overlay exists | Medium | Idea (SEQO MIT allows code, but our stack differs) |
| 5 | **Multi-class epic route**: combine several epics into one zone-ordered route, keeping prerequisites in order, with a "Bring" packing list and either/or branches. | Epic Atlas (MIT), thunnings, EoZ Plan | Partly: Quests Plan/Graph with Group by zone | Medium | Idea (their data is not wiki-only) |
| 6 | **Healing meter: cast heals vs procs** from the spell file, procs behind a chip; HoT ticks to the right target. | SEQO 3.0.1 | Partly: HoT fix 2026-12-13 (healing-meter.md); no cast/proc split found | Small | Code ok (MIT), but likely simpler to write |
| 7 | **Fight suggestions and accuracy tiles**: melee hit % (hits / swings), swing outcomes (dodge/parry/riposte), uptime, spell resist/fizzle, with fix/tip notes. A cheap, honest first step toward Accuracy modelling (measured, not a formula). | EQLAssistant (GPL-3), cohort, Lorekeeper | Partly: proc breakdowns, death recap; no hit-rate/suggestions found | Small-Medium | Idea only (GPL) |
| 8 | **Dungeon crawl timer with personal best** per zone and tier, plus kills-needed estimate per tier. | EQLAssistant, EQ Zera | Partly: crawl kill tracker (dungeon-crawl-kills.md) | Small | Idea |
| 9 | **Spell scrolls on NPC loot grouped by learnable level**, offline. | EoZ 1.1.2 / wiki | Unknown/likely no | Small-Medium | Data from the pack, allowed |
| 10 | **Phone / second screen**: a read-only LAN page (maps, timers, quest plan) behind a pairing code. | EQL-Atlas (Direct Connect), rbroyles (LAN HTTP), PWAs (Beorhtric, risadams, lachadan) | No (open item since Oct) | Medium-Large | Idea; network: owner sign-off |
| 11 | **Zone-to-zone travel route** with ports, boats, translocators, Miragul's Highway, Kunark entries. | seppp, EQL-Atlas, Epic Atlas, EQ Zera, reihans-atlas | Partly: map links/waypoints; check map-improvements.md / leveling-zones.md | Medium | Idea; the port data must come from the wiki |
| 12 | **Pet idle warning** (pet hasn't swung in 10 s of a fight) and spell-fade 10 s warning. | Lorekeeper | Unknown (buff timers and alerts exist) | Small | Idea (GPL) |
| 13 | **Guided first-run tour with feature toggles** (hide tabs you don't use). | EoZ 1.1.0 | No tour found | Medium | Idea |
| 14 | **Copy a fight for chat / as a Discord table.** | cohort, SEQO | Unknown | Small | Idea (BSD-3 allows code) |
| 15 | **Leveling advisor from your own history** (levels/hour at this place vs your usual; where next). | eql-pathfinder (MIT) | Partly: leveling-zones.md, AA/leveling ledger | Medium | Idea |

Also worth a line: raid lockouts per tier, weekly/daily (norrlog, EQLAssistant): check raid-targets.md,
it mentions lockouts. Faction shortcuts: our Factions tab (raise ways All/Quests/Kills, care rule,
repeatable filter) is ahead of SEQO's faction view and lachadan's planner; only lachadan's
"turn-ins to max" calculator and unlock route might add something.

## D. Risky or needs the owner's sign-off

- **Phone / LAN server** (#10): opens a local network port; pairing and security design needed.
- **Community data backends** (SEQO v3, eql-pathfinder, EoZ uploads): we already send drops to the
  wiki (drop-db-submit, opt-in). Anything beyond that (respawns, faction, dialog) means a new
  network flow and the wiki admin's agreement.
- **Publishing to the wiki from the app** (EoZ does it with login): still the open rule-15 item.
- **Feeding back our Amplified Haste / weapon readings to Maergoth**: their README already cites
  our itemUpgrade.ts; offering readings is outward-facing (owner's call).
- **LLM assistant** (cohort: Ollama or paid APIs): network, keys, cost.
- **Installing in-game map packs into the game folder** (EQL-Atlas, hammackj, reihans-atlas):
  writes into the game install; hammackj's pack has no licence.
- **Code from FSL forks (EQ Zera) or GPL/AGPL projects** (EQLAssistant, Lorekeeper, lachadan,
  eqltools): ideas only unless the owner decides on licensing. MIT/BSD projects (SEQO, EoZ,
  cohort, Epic Atlas, VeeshansLedger, norrlog, pathfinder) allow code with attribution, after the
  usual whole-diff read and ADOPTIONS.md row.
- **Downstream fork** cadetmedia/EQ-Companion-Quest builds on our edition: no action, but the owner
  may want to know (licensing/attribution of our MIT work is theirs to keep).
