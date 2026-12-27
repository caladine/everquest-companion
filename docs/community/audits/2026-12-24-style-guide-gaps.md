# Where the app breaks the style guide

Open list, read from the source on 2026-12-24 and checked against the code on 2026-12-27. The rules:
[../agent/STYLE_GUIDE.md](../agent/STYLE_GUIDE.md). Numbers are kept because other notes name them; a missing number is fixed.

- Restyling an old screen needs the owner's word (RULES.md rule 23). Take a whole item in one pass, not drop by drop.
- Remove an item here when it is fixed. Add what you find.
- Paths are under `src/renderer/src/features/` unless they start with `components/`, `overlay/` or `shared/`.
- Size: S is a few places, M one small change over many files, L touches most screens.

## Controls

2. **S. Combat's pill track used outside Combat:** gear/VoidMotePanel.
3. **M. Search boxes drawn by hand instead of `SearchField`,** nearly all with no X to empty them (aa/AaView and maps/world/WorldFilters draw
   their own): achievements/AchievementList, alerts/SoundPacksDialog, alerts/SuggestAlertsDialog, bosses/BossView, buffs/BuffStats,
   character/CarryAll, collections/CollectionsParts, combat/FightPicker, factions/FactionControls, gaps/GapsView, gear/GearFilterBar,
   macros/ButtonSearch, maps/MapMobPane, maps/MapZoneAdviceBar, maps/MapZoneHistory, mobs/MobsView, planner/EffectFilterBar,
   posky/QuestFilterBar (one of its boxes), preferences/PreferencesView, spells/SpellbookToolbar, timers/TimersView, wishlist/WishAdd,
   wishlist/WishlistView. Some say what they search with a `label`, some with a `placeholder`.
4. **S. Chips not looked at yet** (follow-ups in `tests/filterChip.test.mts`): aa/AaCards, aa/AaSpecial, buffs/BuffsView.

The delete colours are settled: red when something of the player's is lost, amber when nothing is (`tests/goodBad.test.mts`). Left amber and not
quite a delete: gaps/NpcGiftNote ("Remove", with "Put back") and gaps/GapsTable ("Mark as player", "Mark as pet").

## Page pieces

6. **M. Page titles not on `AreaTitle`:** aa/AaView, buffs/BuffsView, skills/SkillsView, timers/TimersView, tradeskills/TradeskillsView,
   preferences/PreferencesView. The quest pages use a bigger one (`h5`): quests/QuestPage, quests/QuestPlanPage.
7. **M. Small tags with a height and font of their own instead of `TagChip`:** achievements/AchievementLines, alerts/SoundPackRow,
   bazaar/BazaarItemRow, buffs/ActiveBuffRow, buffs/BuffStats, buffs/BuffsView, buffs/OverlayDiagnostics, character/GearStats,
   gaps/SpellVendorUpdates, leveling/BestSpellsCatalogue. Their size is not the gap: any size is fine while it follows the player's text size.
8. **M. Tables not on the column fit:** the Leveling zone stats, the Pet Den facts and exaltations, the Buff timing stats.

## Hovers and links

10. **M. Long hovers.** The guide asks for 7 to 15 words; about 170 have 16 to 25. `tests/hoverLength.test.mts` fails over 25.
    - It cannot read words a function builds or a prop passes on. Of 182 such texts over 25 words, 75 were kept on purpose: a number's
      breakdown, a list, a wiki's or an NPC's own words, an AA's description, a credit, Wiki Gaps' "what to do".
11. **S. Four `ZoneLink` components:** factions/FactionWorkPanel, maps/TravelRoutes, timers/timerLinks, tradeskills/tradeskillLinks. One in `lib/`
    would do.

## Keyboard

13. **L. Boxes and rows the mouse can press and the keyboard cannot:** about 50 `onClick` on a plain element with no role and no tab stop. Many
    are whole rows: bazaar/BazaarItemRow, bosses/BossListRow, factions/FactionRow, gaps/GapsTable, inventory/CarryTable, loot/lootRows,
    tradeskills/HistoryPanel, tradeskills/RecipeTable. Some also hold a real button that does the same; not checked one by one.

## Words and colour

15. **Kept: title case** on spells/SpellLinesView's tabs. The owner named them so.
17. **S. "/s" on screen:** components/PerfRenderSection, `shared/travelRoute.ts` (a run speed, not a damage rate).
18. **M. Theme colours written as hex codes:** gold `#d9b25f` about 50 times, blue `#6fb3d2`, green `#5fbf72`. Part of them are in overlays,
    which cannot reach the theme and would need shared constants.
20. **S. Comments that name AGENTS.md "UI conventions"** for a rule that moved to the guide. Change them when the file is touched.

## Text that does not follow the player's text size

Owner: no smallest size, "as long as it's all relative to the font size the user choses". In the main window all other text follows: the size
is a zoom of the whole window.

21. **S. Overlay words outside the part that scales, on purpose:** the "Group" word at the foot of both meters (overlay/scopeFloor); every
    overlay's header, its fight or zone name, the number beside it and the list it opens (overlay/OverlayHeader, overlay/OverlaySelect), because
    the header must fit the real window (AGENTS.md, "TWO TEXT SIZES"). `tests/overlayTextInScale.test.mts` fails on a new one.
22. **S. World map names drawn on the picture** (maps/world/WorldSheet: seas, lakes, continents). The picture is fitted to its pane, so from
    100% to 150% text size a lake's name stays 7 px while a zone's goes from 15 to 23. The map's own zoom makes them bigger.
23. **S. The "Still running in the tray" card:** a window of its own at a fixed 380 x 170 with 12 and 14 px text (`tray/trayNotice.tsx`). It is
    not zoomed.
24. **L. Hovers written as a plain `title`:** about 590 in the main window. Windows draws them at its own size. The tray icon's menu and the file
    pickers are the same.

## Rules that could still get a guard test

- Every icon-only button has a name.
- No hover over 15 words, with an allowlist that only shrinks (built for 25).
- No `@mui` import under `overlay/`. It holds today, and only comments say so.
