# Maps, routes, mob places and voidlings

Read this before changing the Maps tab (World, Zone, Voidlings), the route builder, the Map pins overlay, the mob card on a
map, or where the app says loot or a mob belongs. Asks: map-improvements, map-waypoints, voidlings, loot-place and
raid-targets in [requirements](../../requirements/). Measured facts: [MEASURED.md](../MEASURED.md).

## What may be shown

- Nothing that is not in EQ Legends (owner). A port whose spell the client lacks is dropped. The zone picker lists only stems with a
  `<stem>.s3d` or `<stem>.eqg` in the install, because packs made for live EverQuest add hundreds more. When the install cannot be
  read, nothing is hidden.
- Never print a coordinate the wiki, the log or the client did not state. The log cannot teach a succor point.
- Out-of-era zones, home cities and zones with a level lock are not offered by Where to level.
- Mob pictures come only from the shipped raid roster. The wiki catalog names 8,204 images; bundling or fetching them needs the
  owner's word.

## Zone size, speeds and route times

- A speed tier is the game's own Velocity read in the Stats window, never a percentage over the run: Velocity is not linear in the
  buff's percent. A tier nobody has read shows "-" and why (`SPEED_TIERS` in `shared/zoneSize.ts`).
  The one exception is Mount L3: its store text says about Spirit of Wolf, so it shows that speed with "~".
- Your measured speed is the fastest pair of `/loc` lines 2 s to 2 min apart. Over 200 units a second is a port, not a run.
- Route times are straight lines from landing to zone line to zone line, so they are a floor. Nothing is counted in the zone you arrive
  in. A seam no map places gets no time, and keeps the place the zone count gave it.
- The wiki and the client write positions as a `/loc`: map spot is (minus second, minus first).

## Ports

- A port renamed by a patch is the same port: add the rename to `spellRenames.ts` only. Without it every Skyfire and Emerald Jungle port
  disappeared after one patch.
- A spell "cast by NPCs only" is never offered as a cast, but it is kept to join the item that clicks it: every port potion's spell
  is one.
- A port spell's coordinates may be bare, missing or in parentheses (Combine Gate). A new spelling drops the spell with no error; the
  sign is a chip with no cheapest level.
- Holding a port item is not being able to use it. Every item click needs a class of the loadout on now and the item's level (owner's
  game fact, 2026-12-15: "no you have to be that class to use it"). An unknown class list, loadout or level blocks nothing. The hover
  says what it requires. Race is not checked, because the app does not know it; all 31 port items say ALL.
- The item data can lag the game: Tolan's breastplate lacks its Lore Equipped and Attunable flags.

## Succor points and Pick Difficulty

- Owner's game fact: Pick Difficulty lands at the succor point in every zone, and so does a succor or evacuate spell. A raid exit
  returns you to the voidling and is not a pick.
- A point comes from the zone's wiki page, then from the Travel Guide's table. An exact 0, 0 is a placeholder, not data. A point the
  map refutes goes in `OFF_MAP` in `succor.ts` with the reason.
- No correction table in the app (owner: "I should be updating that instead of manually overriding that with my app, right?"). Fix the
  wiki; the next delta rebuilds the file (`gen-succor-points.mts`, checked by `tests/succor.test.mts`).
- Succor spells are not rituals: they need a druid or wizard in the loadout on now, never "a class ever played" as ports do.
- One trick a route, and only when it saves the player's own cutoff (30 s by default); never a chain. Each hover says how the saving was
  worked out. Quick Evacuation's shorter cast is not counted (owner: "This is overkill").

## Zone graph

- It is built once, at idle, from label records only, as the union of all installed map packs: plane entrances are labelled only in the
  default pack. Reading labels took 0.55 s where a full parse took 3.9 s. Owner: compute once, never when a zone is opened. A
  pack installed while the app runs is not noticed.
- `seamFixes.ts` is the one table of seams the packs get wrong. Every row cites a map label, a wiki revision or a log line. Check
  Kunark routes with `tests/kunarkTravel.test.mts`.
- A `to_` label with `(portal` or `(click` is a one-way portal, not a walk.

## The Zone view

- Nothing whose height arrives late may stand above the map row, or the map jumps. The Closest port row keeps a fixed height and
  scrolls inside; sizing it to its content moved the map.
- Zoom and pan never redraw the sidebar (owner). `MapMobPane` is memoized: every prop keeps its identity, and a callback that needs the
  view reads it from a ref. Breaking this cost about 180 ms a wheel step on a 290-row zone. Check: a CPU profile of 16 wheel steps
  shows no MUI frames. A higher figure means a prop changed identity.
- The tab bar must not render each frame (MUI measures its indicator every time), so the viewport lives below `MapsTabs`.
- Never call `useZoneLootHere` or `useWornUpgrades` in `MapsView` or `MapBody`: the map renders each pan frame and the sheet search
  takes 50 to 200 ms. `ZoneLootHereSource` runs them.
- Drags end on no buttons, pointer cancel and lost capture. A MUI Tooltip needs a DOM element as its child.
- No native `title` over a card hover: two hovers draw at once. An empty `title=""` also stops a parent's title.
- The typed `/loc` marker means "where you are": never write it for a link. A typed `/loc` and a logged one are ordered by clock, so a
  wrong PC clock can pick the older.
- The mob's level on the minimap is a guess when no height is stated, and the note says so. The floor slicer has no outdoor rule.
- Guide locations are in `/loc` order. "Show on map" appears only when the Maps tab would show that mob.
- Main reading JSON at launch can break the bundle's load order: a new import needs the inventory watcher e2e.
- Open: Hate and Sky level locks have no ruling.

## The mob card and Loot here

- There is one mob card, `MobCard` in `lib/hoverCards.tsx`. Extend its slots; never write a second.
- An upgrade is Best in slot's own compare behind the sheet's own row gate. Loot here never calls an item an upgrade that the sheet would
  hide. Where the weapon ratio counts, a lower ratio is no upgrade whatever its stats: an off-hand with ratio 0.61 and 38 resists was
  once called better than a 0.97 fist.
- With no inventory export there are no upgrades; the section shows the command instead.
- Common loot counts, and says so with its rarity.
- "Notable" is a magic item from a raid or named mob. No drop rates are in our data.
- The Quest mark means an open step of the quest plan still needs more of it.

## Where loot and mobs belong: open world, Dungeon Crawl, raid

- Each looted copy carries its place, stamped by the engine (`loot_place.rs`). Its rules are those of `crawl_kills.rs`: change
  both; `loot_place_lines.rs` compares them.
- A `- Group` or `- Solo` zone line is a raid instance. `isRaidZoneLine` in TypeScript and `is_raid_line` in Rust must change together.
- The open world and your own instance can print the same line, so a stay may be corrected later. Loot rows are never rewritten: the
  app only appends them. That is why "crawl", known only at the end, is worked out by a join.
- An instance with no completion line stays "Instance": the log cannot tell a normal instance from an unfinished crawl.
- The wiki's zone alone is a guess, shown as "Open world ?".
- An upload's ID leaves the place out, so a report already sent is not sent again when its label changes.
- Other players' sightings ship as `sightingsSeed.json`: mob names only, no counts, dates or zones. A mob the player has looted never
  reads it. Key it with `mobKey` from `planner/itemSupply.ts`, not `shared/mobKey.ts`. Only names the wiki or the roster knows may
  ship, because a looted player's corpse is a source too.
- In the Normal view, a mob nothing places stays, with a mark. A mob in the open world and in a raid is in both views.

## The World map

- World is the landing view. Every link that names a zone goes through the router's `openMapZone` or `openMapAt` and opens the Zone
  view; one that switched tabs by itself landed on World, and the owner reported it. `tests/zoneLinkOpener.test.mts` lists every caller.
- A click on a bubble picks the zone; the panel's name or a double click opens its map (owner: "A single click showing the side panel is
  fine").
- Plan quests, Ports, Clickables and Consumables are layers, off by default (owner: "the world map should not show quests in the plan").
  Zone filters and quest filters are two groups, because quest filters are "useless if they are not planning a quest".
- Filters never change the layout: bubbles keep their size and spot, and typing never redraws the painted map.
- Use my ports is on by default. With a spellbook export it uses the book, which is the character's across loadouts. Without one it
  guesses from the classes played, and says so.
- A port costs 2.5 walks in the search. At 2 a tie went to whichever was found first.
- Only `You feel yourself bind to the area.` sets the bind point. A death says nothing about it: Legends returns you to the zone's safe
  point. Gate is offered only when the export lists it.
- `shared/worldMap/filters.ts`, `ports.ts` and `layers.ts` are shared with the Factions tab. Never import `layout.ts` or `data.ts` from
  them, or the poster tables land in that tab's chunk.
- The two sub-view files must not differ only by case (`mapsView.ts` against `MapsView.tsx`): Windows treats them as one.
- To compare bundle sizes, build the branch's merge-base, not the moving trunk.
- Not built: a port seen cast in the log as evidence. Moving the two font licences into `licenses/` needs a real `npm run dist`.

## Map pins overlay and waypoints

- `/waypoint` takes numbers in `/loc` order as we write it. The client's text says "x, y, z", and nobody has tried it in game: `NS_FIRST`
  in `waypoint.ts` flips it.
- The app may read `[MapViewWnd] Show=` in the game's UI ini, read-only, for Follow map (owner). The game never saves zoom or pan.
- An overlay must never import the mob catalog, directly or through `features/mobs/mobSearch`, `lib/itemSources` or
  `features/slayer/`: it lands in a chunk every overlay loads. After a build,
  `grep -c 'Sandgiant Husam' out*/renderer/assets/conCard-*.js` must be 0.
- A new `localStorage` key of the overlay starts with `eq.maps.overlay`, so its reset finds it (`tests/mapPinsReset.test.mts`).
- Auto-hide never hides an unlocked overlay: a hidden window has no button to bring it back.
- Overlays have no native `title`. Area labels show on hover only (owner). Text size changes names, never a mark's place.
- A locked overlay lets clicks through except on its header, so pins cannot be clicked then. Open.
- Every place that prints coordinates copies them: `CopyLoc` in the main window, the `Spot` pattern in an overlay.
- The extent comes from `overlayExtent`, never `data.bounds`. A map with one flat axis must still fit.
- Keep the zone name the overlay asked for, not the one in the answer: main folds names, and a difference blanks the map for good.
- A refresh looks at every map file: a folder's time does not change when a file is overwritten.

## Voidlings

- Sightings come only from a voidling's own words, the player's own hail, or a consider. Never chat (owner), never another player's hail.
- `voidlingSpots` in `shared/voidlings.ts` is the one derivation for every view.
- Your own log beats a wiki coordinate, which beats the shipped seed (owner: "build MY locations into the app until the wiki has it").
  Retire a seed row by filling `VoidlingWikiNote.loc` once the wiki states the spot.
- Rebuild the seed with `scripts/community/voidling-seed.mts`; it stops when `parity` is older than the engine sources.
- Seed rows also go into the player's wiki export, as "Seen in a player's log". That is intended.
- When one zone has several raids, a `/loc` places a voidling only once the game names the raid.
