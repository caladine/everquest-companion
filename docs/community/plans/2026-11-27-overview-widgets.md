# Overview widgets

Read this before adding a card to the Overview or changing how its cards are laid out. Built: the cards and Customize, the
4-column grid, added widgets with saved settings, Pin to Overview, the Stat line overlay. The laws the code follows are in
[../agent/areas/app-ui.md](../agent/areas/app-ui.md), "Overview"; the asks in [../requirements/overview.md](../requirements/overview.md).

The ask (owner, 2026-11-27): "i think we need the overview section to get some love ... Perhaps we need overview to contain "widgets"
from each of the tabs/sections and they can checkmark/chose which sections go on their personal overlay? and with what settings on
their filters".

## Not built

Each card is a small read of a tab. S = a hook already feeds a small surface; M = needs a new selector or join.

| Card | What it shows | Data it would reuse | Effort |
|---|---|---|---|
| Healing | Heal meter beside Damage | `overlay/HealMeter.tsx` | S |
| Recent events | The last alerts and log events | `overlay/EventLogOverlay.tsx` | S |
| AA | Points banked, AA per hour, the next AA on the plan | Leveling's AA pace, the AA tab's plan | S |
| Wiki gaps here | Gaps in this zone the player can fill | `overlay/GapsOverlay.tsx` | S |
| Plane of Sky | Active Sky quests and what they need | `overlay/SkyQuestsOverlay.tsx` | S |
| Skill-ups | Skills raised this session | the Skills tab's module | M |
| Faction changes | Factions moved this session | the faction ledger | M |
| Tradeskills | The last recipe and the next step | the Tradeskills home tile | M |
| Next unlocks | What the next level or AA unlocks | the Unlocks tab's rows | M |

Wish-list drops of the zone are part of the "Needed here" card, which came later.

- **Stat line picker outside the game** (owner: "potentially" later). Today the picker is on the overlay itself, unpinned.

## The owner's answers

1. **Every card is a widget, the first six included:** "they should be able to add widgets at will and remove at will". Default: the
   first six on, a new one off, so nobody's page changes by itself. (Needed here is on for a fresh install.)
2. **Per install, not per character:** "always the same for every character on that computer".
3. **The player drags to place and picks a width of 1 to 4 columns:** "motes doesn't need to be that big, so it could be smaller".
4. Pin to Overview on the Loot and Timers tabs too: yes. A Factions widget: yes, "they don't have to enable them".
5. **Stat line** ("a very very small 1 line overlay where they can just pick/chose the things they want to include"), with kills and
   fragments per hour.

Defaults taken, never objected to: a wish-list or watchlist Bazaar widget follows the character in play, because those lists are per
character; Reset turns added widgets off and keeps them; one Stat line overlay, terse values, hidden with the other overlays.

## Rules for a card

- One file and one entry in `src/shared/overviewLayout.ts` (a type the player can add several times: `overviewAddable.ts`).
- A card links to its tab and never navigates by itself.
- A live card shows its quiet placeholder while the log is read at launch.
- No card may resize the grid (`minmax(0, 1fr)` columns). DPS over time and the two feeds need two columns: at one, about 245 px, labels
  crowd and names are cut to a few letters.
- The window's width changes only how many columns are drawn (4 from 940 px, 2 from 600, else 1), never the stored width.
- A pin copies the tab's current filters into the widget. What the widget has no field for is not carried: the Loot tab's time range
  and its "Only Plane of Sky items" switch.
- e2e checks the wiring; values are unit tested.
