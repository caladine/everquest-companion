# The Eye of Zomm data pack against our data (2026-11-28)

Which fields we take from the wiki's own data pack, which we do not, and why. The import (`scripts/eoz-import.mts`, rules in
`scripts/sources/eozImport.ts`) runs with every delta. How to run it: [../agent/DATA_REFRESH.md](../agent/DATA_REFRESH.md).

The owner's ruling, which replaced "never import the pack's fields":

> "pull in all data, it's the official wiki tool and cache, but the thing to be careful on. It has a
> date it was created and stored. We need to make sure we don't REVERT changes to that EOZ cache, if
> we do a delta scrape, the delta scrape should be applied AFTER the eye of zom stuff in case he
> doesn't have those changes yet right? And yes, if we can parse the data better our rules win. Just
> be careful we don't get WORSE data. So do some analysis on page update date vs his cached data in
> the tool before we go 100% with it."

Measured offline on the pack of 2026-11-28 (schema 3; 8,158 NPC pages, 11,445 item pages, 279 loot sets, 137 zones) against our data and the
cached page texts.

## The rules

- **Never revert.** A pack value is taken for a page only when the pack's revision is at least ours. 14 of the pack's pages were older than ours that
  day.
- A page whose revision our caches never recorded was not edited since they began (0 of 19,198 were), so the pack may fill it. The exception is a page
  a delta added before 2026-11-28: only when our data is stamped before the pack.
- **A field both sides state stays ours.** Only fields we lack are added: `class`, `raidZones` and `categoryZones` on mobs, and the loot sets.
- **Order:** the import runs before the delta, the delta puts newer edits on top, and the import runs again after it. It gives the same result however
  often it runs.

## Fields both sides have: ours, and why

At the same revision nearly every value is equal. Where they differ:

| Field | Why ours |
| --- | --- |
| NPC level | the pack misreads text: `45[https://web.archive.org/web/20010423...]` as 45-80, `43, Triggered lvl 51` as 43-80 |
| NPC zone | ours is the page's own `\|zone`. The pack adds the zones of the page's categories, taken apart as `categoryZones` |
| NPC position | the pack keeps one of several spawn points (1,009 pages), and reads `7 day respawn(+/- 8 hours)` as (7, 8) and `100% @ (-2400, ...)` as (100, -2400) |
| NPC name | ours is the in-game spelling the log prints (`a cracked skeleton`); the pack capitalises it or uses the page title |
| NPC race | the pack leaves the wiki's italics on |
| Era | ours is the page's banner. The pack writes `Classic` where there is none (2,310 NPCs, 3,204 items): a default, not a claim |
| Item classes, slots | spelling and case only |
| Item stats | the pack drops a container's weight reduction, keeps the first of three ranges, and calls `SV VOID` `SV_CORRUPTION` |
| Item drops | the pack takes unlinked text as a dropper: `gorillas`, `this item is harvested from the ground at Greybloom Farms` |
| Item icon | equal but for Wurm Egg, whose page has a letter in the number (plans/2026-10-28-open-items.md) |

## Fields only the pack has

| Field | Taken? |
| --- | --- |
| NPC `class` | yes, markup and empty claims off (7,896 mobs; equal to the page's own text on all but 2) |
| NPC raid instance rows | yes, as `raidZones` (117 pages; from the Raid Encounters category and the zone pages' "Raid Instance" sections) |
| NPC `categoryZones` | yes, only where it adds a real zone (88 pages; `A Brown Bear`, zone "Various", gets its five) |
| `lootSets` | yes, `lootSets.json` (274 of 279 complete). 383 mob drop entries are set names (`Bronze Weapons`) that match no item |
| NPC `description` | no: cut at 500 characters and 0.9 MB. Our cache has the full text |
| NPC `aliases` | no: 3 pages would gain a name |
| Item `notes`, `details` | no: raw page text we already read into `summary` and `effects` |
| Item drop sources' instance sections, source counts | no: they follow from the mob's `raidZones` and from our own lists |
| Zone aliases | no: `zones.ts` is written by hand. 12 of the pack's are not in it (`sky`, `kerra`, `northro`, `marr`, `Sol A`, `Sol B`, `newsebilis` and others) |

## Not used on screen yet

- `lootSets.json`: a drop that names a set could open into its pieces on the con card, the mob page and the Zone & loot overlay; an item card could
  say "part of the Armor of Stability set".
- The NPC's class on the con card, beside level and race.
