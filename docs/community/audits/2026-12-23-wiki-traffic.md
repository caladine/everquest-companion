# Wiki traffic audit, 2026-12-23

What this project sends to eqlwiki.com, whether it caused the December 22 traffic burst, and what the
new API key rule changes. Report only: no app code was changed.

Every graph on the web page version is a table here. Day-by-day numbers:
[2026-12-23-wiki-traffic-daily.md](2026-12-23-wiki-traffic-daily.md).

## The answer

- **Our own traffic did not cause the burst.** The wiki saw more than 18,000 requests in about 16 minutes.
  Our scripts, agents and the owner's app sent 266 in that whole day.
- **From Thursday, December 31, 2026, noon Eastern (17:00 UTC), API calls that are not signed in need a key.**
  Without one they get HTTP 403, `eql-key-required`.
- **The owner needs one key** for the dev scripts. Most players need nothing.
- **We do not hide or change our IP address.**

## Graph 1: the burst against our traffic

| What | Requests | Share of the burst |
| --- | ---: | ---: |
| The burst, about 16 minutes | 18,000+ | 100% |
| Most one of our programs can read in 16 minutes (one a second) | 960 | 5.3% |
| Our busiest 16 minutes ever (2026-12-20, full item and mob refresh) | 649 | 3.6% |
| Our whole day, 2026-12-22 | 266 | 1.5% |

The 266: 57 logged at the time, 208 from a failed refresh whose ledger lines were lost, 1 page read by an agent.

## Graph 2: development requests by script

Ledger entries as they stood before the back-fill of 2026-12-23, 2026-10-10 to 2026-12-22.

| Script | Requests | Share |
| --- | ---: | ---: |
| Plane of Sky pages (`scrape-posky.ts`) | 2,547 | 49% |
| Delta refresh (`scrape-delta.mts`) | 848 | 16% |
| Page eras (`scrape-page-era.ts`) | 532 | 10% |
| Full item refresh (`scrape-items.ts`) | 431 | 8% |
| Bosses (`scrape-bosses.ts`) | 244 | 5% |
| Full mob refresh (`scrape-mobs.ts`) | 218 | 4% |
| Reads by hand | 113 | 2% |
| Classes (`scrape-classes.ts`) | 72 | 1% |
| File list (`scrape-wiki-files.ts`) | 59 | 1% |
| Full quest refresh (`scrape-quests.ts`) | 57 | 1% |
| Everything else | 96 | 2% |
| **Total in the ledger** | **5,217** | |
| Missing from the ledger (2026-12-22) | 209 | |
| **Total** | **5,426** | |

Plane of Sky used to re-read 215 pages a run. Its last three runs took 6 to 24.

## Graph 3: the owner's app

Both app profiles on the owner's PC, duplicates removed, 2026-10-25 to 2026-12-18.

| Feature | Requests | Signed in? |
| --- | ---: | --- |
| Loot reports | 1,140 | Yes |
| Copy on an item | 104 | No |
| Copy on a mob | 105 | No |
| Copy on a quest | 1 | No |
| Automatic mob lookups (removed 2026-10-26) | 16 | No |
| Live drop numbers | 5 | No |
| **Total** | **1,371** | |

Nothing was sent after December 18. The most in any 16 minutes was 35.

## Who else could have caused the burst

- **Players on current builds: very unlikely, not provable from here.** Their logs stay on their PCs. Reads need a
  click or a switch that is off by default. Loot reports are opt-in and capped at 32 batches in 16 minutes, so
  18,000 would take about 560 players all sending a backlog at once. Recent builds have about 450 to 575 downloads.
- **The original app: possible.** Its last release (v1.16.0, 18,357 downloads) looks up unknown names by itself,
  150 ms between lookups, with no spacing on images. Our builds before 2026-10-26 did the same.
- **The names look alike in the wiki's logs.** Original: `everquest-companion/0.1 (personal quest tracker)`.
  Ours: `everquest-companion/0.1 (+https://github.com/kaltinril/everquest-companion)`.

## Every place we call the wiki

| Where | When | Needs a key? | If nothing changes |
| --- | --- | --- | --- |
| App: Copy on an item (`itemLookup.ts`) | Click, when no local data has the name | Yes | Copies from the log; the row stays unchecked; risk of duplicate pages |
| App: Copy on a mob or merchant (`mobLookup.ts`) | Click; kept 30 minutes | Yes | Says "Couldn't reach the wiki"; copies from the log alone |
| App: Copy on a quest (`gapQuestLive.ts`) | Click; kept 30 minutes | Yes | Copies from the log alone; no merge with the page |
| App: live drop numbers (`wikiDrops.ts`) | Opening a mob page, switch on (off by default); kept a day | Probably; the wiki does not say | Shows the drop data shipped with the app |
| App: loot reports (`dropObs/client.ts`) | Switch on (off by default); a batch every 30 seconds | No, if a Bot password counts as signed in | Should keep working |
| App: Publish to wiki (`wikiEdit/client.ts`) | Player signs in, reviews, clicks Publish | No, if a Bot password counts as signed in | Should keep working |
| Dev: wiki refresh (`wiki-delta.sh`) | Before each release; recent runs 48 to 265 requests | Yes | Stops at the first wiki call |
| Dev: full refreshes (`scrape-items`, `-mobs`, `-quests`, `-spells`) | Rare | Yes | Fails |
| Dev: images (`fetch-wiki-images.mts`) | New icons only | The wiki does not say | Unknown |
| Dev: reads by hand (`wiki-call.mts`) | When someone checks a page | Yes | Fails |

The Gaps list, hover cards, mob pages, loot toasts, quest guides and icons make no wiki request of their own.
Wiki links open in the player's browser.

## Working without a key

| Need | Replacement | Added size | What is lost |
| --- | --- | --- | --- |
| Does an item or mob page exist? (188 of the owner's 210 Copy requests) | Ship the dataset's 27,276 page titles | 0.16 MB compressed | Pages made since the build; quests need our own list |
| Has the page changed since our copy? | Ship 20,193 item and mob revision numbers | 0.19 MB compressed | Edits since the build |
| Copy on an existing quest | Our saved text of 992 pages | Up to 1.2 MB compressed | Edits since the build; not safe for whole-page paste |
| Copy on an existing mob | Our saved text of 8,302 pages | 1.9 MB compressed, 15 MB unpacked | Same as quests |
| Drop numbers | Already shipped, 3,923 mobs | None | Reports since the build |
| Development refresh | The GitHub dataset has item and mob facts, but no page text, quests or spells | 7.5 MB, already downloaded | Not a full replacement: a key is needed |

- **Speed:** local answers are instant. A live Copy takes about 0.3 seconds for a search, over a second with a page read.
- **Stale data:** a whole-page paste merged from old text can erase other people's newer edits. Without a live read,
  Copy on an existing page should give only the lines to add.
- **Not worth it:** every player downloading the dataset (7.5 MB compressed, 150 MB unpacked).

## Who needs a key

- **The owner:** one, made at Special:ApiKeys and kept in an environment variable. Never in the repo or the app:
  the wiki forbids keys in repositories and downloadable apps.
- **Players:** only for live Copy on existing pages and live drop numbers. A saved Bot password may do instead.

Suggested order:

1. Before December 31: create the key and have the scripts send it (`X-EQL-App-Key` header).
2. Ship the page-title list.
3. Use the player's saved sign-in for live Copy; without one, give only the lines to add.
4. Replace "Couldn't reach the wiki" with a message that explains the sign-in.

Questions for the wiki's admin:

1. What User-Agent and time did the burst have?
2. Does a Bot password session count as signed in?
3. Do `eqldrops`, `eqlmetadata` and image downloads need a key?
4. Eye of Zomm 1.1.5 makes a key per installation, with no account. Can other apps do that?

## IP address

The app and scripts hold no proxy, VPN, Tor or address-rotation code, and no GitHub workflow calls the wiki. The
owner's PC had no proxy and no Windows VPN profile on 2026-12-23. The only proxy settings in the repo point tests at a dead
local address to block them from the internet. Every app and script request to the wiki names this project; an
agent's own page fetch does not.

## The agent sessions of 2026-12-22

About 4,500 shell commands scanned. Nothing hid, looped or hammered the wiki. Four things were off:

1. 208 wiki requests were never logged. The refresh of 22:48 to 23:01 UTC failed on missing packages, and its ledger
   lines went with the discarded work tree. Any refresh that fails this way loses its record.
2. The refresh ran twice, because a junction mistake in clean-up had removed the packages. The second run cost 57.
3. An agent read `Item_Upgrade_System` directly, outside the ledger.
4. The Project 1999 wiki answers 403 to our boss lookup, 15 times in the ledger, and we still ask on every refresh.

## Limits

- Agent session logs on this PC start 2026-12-19. An unlogged read before then would not show.
- The ledger started 2026-10-23. The 2026-10-18 full scrape is not counted.
- This audit read two wiki pages (Main_Page, API_Documentation), made no API calls, and those two reads were outside `wiki-call.mts`.
- The 209 missing requests of 2026-12-22 and those two reads were back-filled into the ledger on 2026-12-23
  (`backfilled: true`). "In the ledger" and "missing" in this audit mean before that.
