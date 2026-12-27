# Links into and out of the Quests and Collections tabs

Owner, 2026-12-03: "kick off an agent to make sure we integrated and cross linked things between these new pages correctly". Every link
was followed in the code, and the trips with Back run in `tests/e2e/quests-crosslinks.e2e.mts`. Checked against the code again on
2026-12-27. Row ids (A5, A15, B2) are named in code comments.

## Not linked yet

| # | From | Missing | Note |
| --- | --- | --- | --- |
| B8 | Unlocks: a task's quest chips | the chip opens the giver's Mobs page, not the quest | changes a click the tab chose: ask the owner |
| B10 | Gear > Plan: "quest: <name>" (`PlanRunTile.tsx`) | plain text | `QuestSource` in `planData.ts` keeps no page |
| A13 | Quests and Plane of Sky | neither points at the other | the class Sky tests are not in the quest catalog. Owner |
| A17, D1 | Collections and Quests | neither says an item is both a piece and an epic item (18 of 340 pieces, all epics) | the catalogue is read from the client's files at run time. Owner |
| B12 | Quests overlay rows | a click only folds the row | Owner |
| A16 | Collections: a chapter's reward | no door into the Achievements tab | needs a focus slot like `openFactions` |
| B14 | Any tab to Collections | nothing links in | needs an `openCollections(item)` slot |
| B15 | Mobs item dialog: a Plane of Sky chip | takes no click there | no opener is passed down |

A step's written position stays text on purpose (A5): the map draws the mob page's position, never a quest page's numbers. The NPC
panel's "Show on map" rings the NPC's pin instead.

## How the app links

- Item name: `KnownItemTooltip` on hover; a click opens the Loot drill-down (`routing.openLoot`). On the Quests tab a click opens the side
  panel first, by design.
- Mob: `routing.openMob`. Zone: `openMapZone` (no Back) or `openMapZoneBack`. A spot: `openMapAt` rings a mob's pin.
- Faction: `FactionLink`. Spell: `lib/spellLink.tsx`. Recipe: `lib/tradeskillLink.tsx`. Quest page: `useQuestPageLink`. All four are
  contexts from `lib/appLinks.tsx`.
- Back: `appRouting.ts` parks the view a link left, with its state (`lib/viewHistory.ts`); the receiver draws "Back to <tab>".
- A click-through hover card takes no click, by design.
- Quests' faction names in the graph legend are the ignore toggle, not a link (plan D32).
- Collections joins by item id, so a `+N` copy counts. Quests joins by name.
