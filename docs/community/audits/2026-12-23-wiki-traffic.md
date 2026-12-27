# Wiki traffic audit (2026-12-23)

What this project sends to eqlwiki.com, and whether it caused the traffic burst of 2026-12-22. By day:
[2026-12-23-wiki-traffic-daily.md](2026-12-23-wiki-traffic-daily.md). The API key and how it is used now: [../agent/WIKI.md](../agent/WIKI.md),
"The API key". What the app may send: [../requirements/wiki-traffic.md](../requirements/wiki-traffic.md).

## The answer

**Our traffic did not cause the burst.** The wiki saw more than 18,000 requests in about 16 minutes. Our scripts, agents and the owner's app
sent 266 that whole day.

| What | Requests | Share of the burst |
| --- | ---: | ---: |
| The burst, about 16 minutes | 18,000+ | 100% |
| Most one of our programs can read in 16 minutes (one a second) | 960 | 5.3% |
| Our busiest 16 minutes ever (2026-12-20, full item and mob refresh) | 649 | 3.6% |
| Our whole day, 2026-12-22 | 266 | 1.5% |

We do not hide or change our IP address: the app and scripts hold no proxy, VPN, Tor or address-rotation code, and no GitHub workflow calls the
wiki. Every app and script request names this project.

## Who else could have caused it

- **Players on current builds: very unlikely, not provable from here.** Their logs stay on their PCs. Reads need a click or a switch that is off
  by default. Loot reports are opt-in and capped at 32 batches in 16 minutes, so 18,000 would take about 560 players all sending a backlog at
  once. Recent builds have about 450 to 575 downloads.
- **The original app: possible.** Its last release (v1.16.0, 18,357 downloads) looks up unknown names by itself, 150 ms apart, with no spacing on
  images. Our builds before 2026-10-26 did the same.
- **The names look alike in the wiki's logs.** Original: `everquest-companion/0.1 (personal quest tracker)`. Ours:
  `everquest-companion/0.1 (+https://github.com/kaltinril/everquest-companion)`.

## What we sent

**Development,** 2026-10-10 to 2026-12-22: 5,426 requests (5,217 in the ledger, 209 put in afterwards).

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

Plane of Sky used to read 215 pages a run; its last three runs took 6 to 24. A refresh before a release takes 48 to 265 requests.

**The owner's app,** both profiles, 2026-10-25 to 2026-12-18: 1,371 requests, at most 35 in any 16 minutes.

| Feature | Requests | Signed in? |
| --- | ---: | --- |
| Loot reports | 1,140 | Yes |
| Copy on an item | 104 | No |
| Copy on a mob | 105 | No |
| Copy on a quest | 1 | No |
| Automatic mob lookups (removed 2026-10-26) | 16 | No |
| Live drop numbers | 5 | No |

The Gaps list, hover cards, mob pages, loot toasts, quest guides and icons make no wiki request of their own. Wiki links open in the player's
browser.

## Working from shipped data

Measured for doing without live reads. The page titles ship now (`src/main/data/wikiTitles.json`).

| Need | What could ship | Size, compressed | What is lost |
| --- | --- | --- | --- |
| Does a page exist? (188 of the owner's 210 Copy requests) | 27,276 page titles | 0.16 MB | pages made since the build |
| Has a page changed since our copy? | 20,193 item and mob revision numbers | 0.19 MB | edits since the build |
| Copy on an existing quest | our text of 992 pages | up to 1.2 MB | edits since the build |
| Copy on an existing mob | our text of 8,302 pages | 1.9 MB (15 MB unpacked) | the same |

- A whole-page paste merged from old text can erase other people's newer edits. Without a live read, Copy gives only the lines to add.
- Not worth it: every player downloading the wiki's dataset (7.5 MB compressed, 150 MB unpacked). For our refresh it holds item and mob facts, but no
  page text, quests or spells.

## Mistakes to avoid

- A refresh that fails and has its work tree thrown away loses its ledger lines (208 requests that day). Save them first.
- An agent reads a wiki page through `wiki-call.mts`, never with its own page fetch: the ledger does not see that.
- The Project 1999 wiki answers 403 to our boss lookup, and every refresh still asks.

## Questions for the wiki's admin

1. What User-Agent and time did the burst have?
2. Do `eqldrops`, `eqlmetadata` and image downloads need a key?

## Limits

The ledger started 2026-10-23, and the full scrape of 2026-10-18 is not in it. Agent session logs on the owner's PC start 2026-12-19, so an unlogged
read before then would not show.
