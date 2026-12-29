# slayer-tab: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). Rows
before 2026-10-10 were gathered that day from agent notes and the branch history.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-09-28 | owner | Where to go to finish Slayer achievements, several picked together, shaded on the map. | built |
| 2026-09-29 | owner | Redesign it for any and all achievements, grouped like the game window. | built (Achievements tab) |
| 2026-10-05 | owner | No faction hits switch, Zone I'm in filter, zone sort, Closest first = least left. | built |
| 2026-10-10 | owner | Scraper bug review: a mob whose wiki faction line is negative under an `oppfac` span, or names the faction without a link, counts as a faction hit. | built |
| 2026-10-11 | owner | A Plane of Sky "Primary Class Unlock" achievement must not count its "will autocomplete if you confirm" or "can be bypassed with a token" lines as requirements (a Bard read 5 of 8 with six rewards). | built |
| 2026-10-11 | owner | No lag (app-wide sweep): the Achievements list mounts the whole dump (501 rows: 383 ms open, 293 ms first keystroke, 326 ms clear, 274 ms stalls). Memoize rows, window the list, defer the query. | built: rows memoized, the query deferred, one windowed list |
| 2026-10-12 | owner | Completed achievements must still be clickable to see which zones their mobs are in. | built: a finished kill line keeps its checkbox and zone count; picking it ranks its zones; with nothing picked, only open counters are ranked |
| 2026-10-12 | owner | A way to find and clear checked achievements without scrolling 100 rows. | built: Show: Checked (N) lists only rows with a checked counter, open or complete, not stored; the button reads Clear checked (N) |
| 2026-10-17 | owner | Out-of-era wiki content is never offered as if it were in the game, across all wiki data, not only items (A Hatebone Drake, a `{{FearHateRevamp Era}}` mob, was listed under Achievements Where to go): every wiki record keeps its page's era banner, and every list applies the app's one era rule (recommending lists hide out-of-era entries, lookups tag them). | built: Where to go, the slayer map and Zone I'm in drop a mob the era rules put out |
| 2026-10-17 | owner | The log outranks the wiki banner: nothing the player's log shows they looted, killed, considered, cast or entered may be hidden or marked out of era ("I've seen it drop so it can't be out of era"); measured against the whole log before the era work merges. | built: whatever the log met is in era |
| 2026-11-03 | reruem (fork #5); owner 2026-11-19 | Dragonbane's "Where to go" lists An Emerald Drake, which does not advance it; only Lord Nagafen and Lady Vox do. Owner: the wiki files the drake as a Dragon; work out a fix that is a rule ("I would hate to hard code it to the 2 raid bosses"). | built: a rule, no boss list: a wiki race of Dragon yields to a name that says drake, wurm or wyvern, so the drake is listed under the drake achievements as an estimate (`agent/areas/raids-and-factions.md`) |
| 2026-11-19 | owner (the bug hunt of that day) | Two defects on Where to go: a mob whose wiki level is written with a tilde, an en dash or a slash (An Emerald Drake, `8 ~ 14`) showed only its low level, and its zone's top level came out low; and the `est.` chip had no explanation, so the drake (wiki race Dragon) read as the app being wrong. | built: levels joined by a hyphen, dash, tilde, slash or `to` read in full; the `est.` chip's hover says why ("Read from its name: the wiki says Dragon, but the game counts drakes separately.") |
| 2026-12-07 | owner (via faction-tab.md row of this date: Race Unlock - Gnome completed in the log after the dump) | The Achievements tab reads an achievement done when the dump says `C` OR the log printed `You have completed achievement: <Name>`, at any time, without another `/outputfile achievements`. | built, not seen on screen: only the achievement's own status changes; its requirement lines stay as printed |
| 2026-12-12 | owner | "all tabs that show gear or mobs need an expandable chip for era, so i can limit it" | built: the shared Era chip in the plan's controls; its last row is the old "Zones not open yet" switch |
