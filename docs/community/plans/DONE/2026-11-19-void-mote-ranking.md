# Void mote ranking

Built: the Gear tab's Void motes. The rules in short are in [areas/gear.md](../../agent/areas/gear.md), "Void motes"; the asks in
[gear-tab-improvements.md](../../requirements/gear-tab-improvements.md). This file keeps why each number is what it is, and the questions the owner has not
answered. Code: `src/shared/planner/itemSupply.ts` (how fast copies come in), `voidMotes.ts` (the ranking and the week's plan).

## Questions for the owner (open)

1. Blood's Unity and the Talisman of Kejaar Kerrath took all three motes at +7 while a +9 and a +8 piece waited. Is finishing one item worth more
   than the single dearest tier? If so the plan can prefer the item three motes finish.
2. Indicolite Breastplate sat at +9 for weeks with no mote spent on it. Should drops of trash in Hate and Fear rank below every raid boss's drop whatever the tier?
3. How is Blood's Unity come by: a drop or a quest reward, and at what tier? The data lists it as Lord Rikantus Everling's drop; no loot line shows it.
4. Which other mobs belong on the hard-mechanics list beside Lord Rikantus Everling?
5. With nothing at +7 the tab says to hold the motes, and only three can be held. Is that right, or should it name the best of the rest?
6. The estimate assumes copies are farmed at difficulty 4. Is that right for other players?

## The owner's rules (2026-11-19)

- Six things make an item hard to come by: how often the mob can be killed; placeholders; how often the zone, instance or raid can be started; the chance it drops;
  copies are wanted at +4; how hard the zone and the mob are ("Lord Rick").
- A weekly raid boss's drop that needs a group at +4 is worth a mote ahead of a "Rare" drop from random trash. A common drop from many mobs is the easy end.
- Three void motes a week, so each is valuable. Several may go on one item.
- Almost never below +7. Exception: an item extremely hard to get, such as the Plane of Sky ranger bow, may take one at +5 or +6.
- The ranking should roughly agree with what the motes were spent on. "I wouldn't use it on a crushbone belt."
- Fragments of Potential count at the one small rate below, for everybody. A higher rate for players who run crawls was measured and declined. Owner, 2026-11-29: "unless
  you're doing a D0-D3, you won't get many potentials lower than a Major.... so i don't see why we'd be recommending this."

## Game facts used

From the committed wiki pages (Mote Guide 59130, Item Upgrade System 57487, Difficulty Levels 58090, Personal Instance 58092, patch notes 57054).

- Tier T to T+1 costs 2^T item experience. A merged copy at +N gives 2^N: a +0 copy 1, a +4 copy 16.
- What each mote gives, and the tier it raises an item to (`Item Max Tier`, one above the "(+N)" the Mote Guide prints):

  | Grade | Mote, item | Mote, spell | Fragment, item | Fragment, spell | Max tier |
  | --- | --- | --- | --- | --- | --- |
  | Infinitesimal | 1 | 1 | 2 | 2 | 1 |
  | Minor | 1 | 1 | 3 | 4 | 2 |
  | Lesser | 2 | 4 | 4 | 8 | 3 |
  | Potential | 4 | 8 | 6 | 16 | 4 |
  | Major | 5 | 16 | 8 | 32 | 5 |
  | Greater | 6 | 32 | 11 | 64 | 6 |
  | Superior | 7 | 64 | 16 | 128 | 7 |
  | Grand | 8 | 128 | 22 | 256 | 8 |
  | Ascendant | 9 | 256 | 32 | 512 | 9 |
  | Infinite | 10 | 512 | 45 | 1024 | 10 |

- Two of a grade condense into one of the next. The page says the construct takes up to Grand ("Needs Confirmed"), so Infinite may not be reachable that way.
- At most three void motes a week, from solo and group raids together, and only three can be held. The week resets Tuesday about 8 AM PT.
- Loot rolls the zone's difficulty or higher: D4 drops +4.
- Each named raid creature gives full loot once a week per difficulty. Inside the lockout a kill still gives one drop from its own table.
- A personal instance has 2 charges, one back an hour, and every spawn is up at the start.
- The wiki's "5 Greater for +5 to +6" is 30 points against the 32 the tier costs. The owner's "about 1 Major for +0 to +4" is 15 points, 3 Major, by the tables.

## Measured

The owner's logs, 2026-08-12 to 2026-11-19 (14.3 weeks). Rates an hour are in [MEASURED.md](../../agent/MEASURED.md), "Motes, fragments and loot".

- Void motes received: three in every one of 14 weeks. Every one was used at +7 or higher, usually all three on one item to finish it.
- Loot at D4 is +4: 7,988 of 7,989 pieces.
- Gear looted a kill at D4: raid roster 1.83, named 0.99, common 0.39. Median loot list: 14, 2, 7.
- One item from one mob at D4: Innoruuk's jewellery 21 to 43% a kill; Grandmaster R`Tal's Indicolite 33 to 42%; the same Indicolite from trash 1 to 4%.
- A raid boss at D4: 1.3 kills a week. A plane's instance is made again after 67 to 92 minutes.
- By ordinary motes alone a tier from +4 up costs 0.9, 2.6, 8.2, 28, 98 and 353 hours. The jump from 8 to 28 hours at +7 is the owner's "almost never below +7".
- Fragments, one player who runs crawls (46.7 active hours, 62 crawls): 2 to 4 times the item experience of the motes, most at high tiers. A player who does not run crawls
  gets about 3 item experience an hour, which is nothing.
- Later kills of a boss inside one week at D4: Cazic-Thule gave 1, 2 and 0 items. Dread, Fright and Terror gave Slime Blood on 8 of 9 such kills and on 1 of 15 first kills of a week
  (`RERUN_BOSSES`, `RERUN_FAVOURS`; `tests/voidMoteRaidWeek.test.mts`).

## How it ranks

For each worn item below +10 (a +10 piece is a row only for the Void Fragment of the Beyond):

1. **Gain:** what the next tier adds for the chosen focus or stat.
2. **Supply:** item experience a week that copies bring, every stated road added. A drop road is kills a week x chance x 16 / hardness; a quest road is turn-ins a week x 1.
3. **Hours a mote saves:** `2^tier / (supply an hour + share x ordinary-mote experience an hour at that tier)`.
4. **Score:** gain x hours.
5. **Gate:** +7 or higher is a pick. +5 and +6 are a pick only when supply is at most 0.5 experience a week. The rest reads "not yet" and never takes a mote.
6. **The week:** the best pick takes a mote, the item is weighed again one tier higher, up to three. When picks run out the rest are held.

A page that states no source leaves supply out, and the row says "Not listed". That reads as scarce, by choice. Every assumed fact is named on the row's hover.

### The weights (`itemSupply.SUPPLY`, `voidMotes.MOTE_RULES`)

| Constant | Value | Reason |
| --- | --- | --- |
| `dropCopyExp` / `madeCopyExp` | 16 / 1 | a +4 copy against a +0 one |
| `dropsPerKill` raid / named / common | 2 / 1 / 0.4 | measured 1.83 / 0.99 / 0.39 |
| `lootDefault` raid / named / common | 14 / 2 / 7 | measured medians |
| `respawnDefault` | 600 s | the owner's camps run 530 to 570 s |
| `commonPoints` | 4 | a guess: a common mob stands in several places |
| `killsPerHourCap` | 30 | a guess |
| `instancesPerHour` | 1 | 2 charges, 1 an hour |
| `raidKillsPerWeek` | 1 | the weekly lockout; measured 1.3 |
| `raidRespawn` | 1 day | a stated respawn this long is a raid-style target |
| `raidRunsPerWeek` / `raidZonePoints` | 16 / 6 | the ceiling, not the habit: the rule asks how often it can be started. 20 hours over a 75 minute clear. 6 points is a guess |
| `partsPerHour` / `craftedPerHour` | 2 / 4 | guesses, always listed as assumed |
| `hard.raid` / `hard.group` | 2 / 1.5 | judgment |
| `hard.levelStep` | 0.2 a level over 50 | judgment: level 65 is 4 times slower. Not applied inside raid zones |
| `hard.mechanics` | 2 | judgment, hand-kept list |
| `hoursPerWeek` | 20 | turns a weekly kill into an hourly rate; the order is the same from 5 to 35 |
| `moteExpPerHour`, `fragmentExpPerHour` | per tier, +4 to +9 | measured, one player, level 50, D4 |
| `moteShare` | 0.05 | judgment: one item's share of the ordinary motes among about twenty worn pieces and the spells |
| `minTier` / `rareMinTier` / `rarePerWeek` | 7 / 5 / 0.5 | the owner's rule and exception; 0.5 lies between the Sky test rewards (0.07 to 0.34) and a raid boss's drop (1.0) |

## Review

- At `moteShare` 0.5 the supply was worked out and then did not count: the ordinary motes outweighed the copies of anything scarce, so the tier alone ordered the list and trash
  armour led every raid boss's drop. That is why it is 0.05.
- `raidRunsPerWeek` went from 2 (the owner's habit) to 16 (the ceiling). What separates trash of a plane from its boss is the lockout: more runs bring more Indicolite,
  never more of Innoruuk's.
- A best total over the three motes was tried. It put all three on a +7 raid piece ahead of finishing a +8 one, against the list's own first row, so the plan stays one mote at a time.
- Checked against the owner's loot: Indicolite Breastplate 0.35 a week at +4, modelled 0.31. The plan for one week matched what the owner merged that night; Blood's Unity and
  the Talisman are not explained (question 1).
- The hours are an index, not a forecast: a raid boss's +9 reads 4,180. They are for the order.

## Known gaps

- Drop rates are a proxy. Innoruuk's items are modelled at 12.5% and measured at 21 to 43%, so raid supply is about threefold too low. The order holds; the 0.5 of the exception is the
  number most exposed.
- The player's own loot history is not read.
- A quest is assumed repeatable and its reward +0.
- Not modelled: spells, banked progress, a piece about to be replaced, raid kills at D0 to D3 (up to 15 more experience a week), the one sure drop inside a lockout.
