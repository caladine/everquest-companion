# bazaar-tab: what was asked for

The Auction House tab since 2026-12-16 (view id, stored keys and test ids keep the name `bazaar`).

Every request this feature has taken, newest at the bottom; rules in RULES.md, rule 19. The first rows were gathered on
2026-10-08 from the branch's commits, which record what was built but not always who asked; those say "owner".

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-06 | owner | A tab of what trade chat asked and offered for items: per day, per item, per upgrade tier and per direction (selling, buying, trading). | built |
| 2026-10-06 | owner | Price-over-time charts; a 30-day trend on every row; medians with outliers left out. | built |
| 2026-10-06 | owner | A 7-day average and a predicted price, for asking and for offered. | built |
| 2026-10-06 | owner | The parser reads "paying 4k" after several items, a buy that opens with "paying", and a price before "for" and an item. | built |
| 2026-10-06 | owner | Every column of the list sorts by clicking its header. | built |
| 2026-10-07 | owner | The parser reads acronyms (CoF, RBB, FBSS, SSoY, BCG) where one item fits, glued item links, every tier of a listing, and numbers that count. | built |
| 2026-10-07 | Malkil | A watchlist of items to buy, to sell or only watch, with live alerts. | built, reshaped 2026-10-08 (below) |
| 2026-10-07 | Malkil | A buy alert at or under a price, or at or under a share of the item's 7-day median asking. | built |
| 2026-10-07 | Malkil | A sell alert at or over a price; a buyer naming no price still alerts. | built |
| 2026-10-07 | owner | Wish-list and Popular filters; item icons on the rows. | built |
| 2026-10-07 | owner | "All tiers as one": one row per item, every tier read as +0. | built |
| 2026-10-07 | owner | Who said what: each day keeps its quotes (one per person per day, the latest 20), shown in the chart hover and an offers list. | built |
| 2026-10-07 | owner | Export the offers as CSV for Excel. | built |
| 2026-10-07 | owner | Hide No Drop / No Trade items. | built |
| 2026-10-07 | owner | A Price at slider (+0 to +10, from +4) for All tiers as one, estimates marked; an item never offered above +0 is not grown. | built |
| 2026-10-07 | owner | A days window; item names hover and open their Loot page; M for millions. | built |
| 2026-10-07 | owner | The picked item's panel folds away to give the list the screen. | built |
| 2026-10-07 | owner | Price floors All, 1P, 100P, 1K, 10K and 100K; platinum written as p. | built |
| 2026-10-08 | Malkil | WTB and WTS must not share one alert toggle. | built (two boxes) |
| 2026-10-08 | Malkil | Watching needs to make sense next to the alert controls (it had no toggle and no explanation). | built (a Watch switch; neither box = only watched) |
| 2026-10-08 | Malkil | The alert should follow the same structure as the Alerts tab. | built: a seeded "Bazaar watchlist match" alert |
| 2026-10-08 | owner | Keep it very simple; an item can be watched for any reason. | built |
| 2026-10-08 | owner | WTS and WTB can both be on for the same item at the same time. | built |
| 2026-10-08 | owner | Use the existing alert framework, so its sound, voice, banner, cooldown and history apply. | built |
| 2026-10-08 | owner | Keep the price thresholds Malkil asked for (they were dropped by mistake in the simplification and restored the same evening). | built |
| 2026-10-11 | owner | Efficiency pass: the Bazaar's item facts (icon, no-trade) load in one batched call for the whole list, not one lookup per item. | built |
| 2026-10-11 | owner | An "ignore outliers" rule: a price far above or below everyone else's (someone trying to fake the market price) is left out of the shown prices. | built: a price more than four times above or below the item's median is left out once three prices exist |
| 2026-10-11 | owner | A toggle for ignoring outliers, with a tooltip explaining it. | built: on by default |
| 2026-10-11 | owner | A tradeskill filter: items for sale that belong to a tradeskill. | built |
| 2026-10-11 | owner | A search by quest, to see the price of quest items. | built |
| 2026-10-11 | owner | A second chart beside the price chart: the average price per 4-hour period of the day in the user's time zone, to see whether things sell cheaper at night when fewer people are on. | built: six periods of the player's local time, from the kept quotes |
| 2026-10-11 | owner | The two Bazaar charts carry titles. | built |
| 2026-10-11 | owner | The search feels laggy: typing freezes the tab for a moment while it filters every item. Make typing smooth. | built: under 1 ms a keystroke on 2,000 items |
| 2026-10-11 | owner | Still about 500 ms on the first character and a little less on each next one after the summary split: measure it in a real renderer and fix the paint. | built: 538 ms to 18-87 ms a keystroke |
| 2026-10-12 | owner | The time-of-day chart says am/pm, not 24-hour times, and never the words "your clock". | built |
| 2026-10-13 | owner | Deepwater Ink prices read wrong: `wts Deepwater Ink 40 100 each` shown 40k (most likely 40 inks at 100 each), and `100x Deepwater Ink 6k` shown 6k (a total for 100, so 60 each). A count with a total is a per-item price; a bare number beside `each` is not thousands. | built |
| 2026-10-13 | owner | Do not guess on poorly worded trade lines: an offer the reader cannot be sure of is still listed (its line, and whether it was a sell, buy or trade) but is not used in any count, median or alert. Wrong counts from a complicated guess are worse than a missing count. | built: 2,087 of 2,189 priced offers counted on the owner's log, 102 listed only |
| 2026-10-13 | owner | The item detail's offers list (Who's offering) sorts by every column: When, Who, direction, Price, What they said. | built (Side and, on the whole Offers list, Item too; unpriced lines sort last) |
| 2026-10-13 | owner | A filter on the offers list to view one seller (who posted). | built (Who box, everyone who posted, busiest first) |
| 2026-10-13 | owner | The Who drop-down shows each person's average price over the last 10 times they sold or bought. | built, in the item view only, selling and buying apart. One quote per person per day is kept, so it is their last 10 days of posting; the whole Offers list mixes items, so no average there |
| 2026-10-13 | owner | In the Who list, leave out people with no priced offers and people who offered only once. | built: the table and the whole Offers list keep everyone |
| 2026-10-16 | owner (bug hunt, 2026-10-16) | With All tiers as one, the Who box averaged raw prices from different tiers. | built |
| 2026-10-17 | owner | Duplication clean-up (DRY without going overboard): where whole functions or components are copies with the same behaviour, keep one (the more efficient one that loses no functionality) and use it everywhere; 1-3 identical lines are fine; nothing may change what a feature does. | built |
| 2026-11-19 | owner (the bug hunt of that day) | Bazaar defects found in the hunt: a price written with a comma (1,500pp) was counted as 500pp or 0; a price before "for" was given to every later item and that item's own price was dropped; an offer with two prices back to back was counted at the first; a price with no unit before its item was counted; an every-tier watch stayed silent on a tier that had its own watch with that side off; a watch price was shown rounded (12500 as 13k) in the field, the chip and the alert. | built: comma prices, a price before "for" for the one item after it, back-to-back prices and a leading price with no unit listed but not counted; a watch falls back per side to the every-tier watch, and thresholds are shown in full |
| 2026-11-20 | owner ("This new tradeskill tab should not feel like an after thought, and it should be fully integrated with maps and other tabs") | A way from the Bazaar into the Tradeskills section. | built 2026-11-20: a "<Tradeskill> recipes" button beside the Tradeskill picker once one is picked |
| 2026-11-21 | owner ("if there are real bugs found fix them, why do you need to list them?") | Ticking Every tier must not wipe another watch's prices, and the list's columns fit the default window. | built 2026-11-21, not seen on screen: the tick is off while an every-tier watch exists, with the reason on hover. No column removed, no price merged |
| 2026-11-23 | owner (bug hunt follow-up: real bugs get fixed) | A tier row's watch chip must name what alerts on that tier. | built, not seen on screen |
| 2026-11-23 | owner (answering the bug hunt's open questions): "we can't accomidate every option, if it's a werid non-formal scenario you can listr the item as being sold or requested but just put no price, and show the line below" | An auction line in an irregular price shape (e.g. "WTS 3k each: A \| B \| C 10k") lists each item as sold or wanted with no price, and shows the raw line beneath. | built: an item with a price before it and a different one right after its name is listed with no price |
| 2026-11-27 | owner (2026-11-27: "lets do all the agent's recommendations", audit dup-ui-a-7) | The quote and offer lists remember their sort across tab switches and restarts. | built 2026-11-27, not seen on screen |
| 2026-12-01 | owner (Kunark readiness Q3, 2026-11-28: "we'll need to rework it, it may become obsolete, but we can investigate at that time"; ruling 2026-12-01: "Do what we can that we are aware of for kunark sure, but some stuff we won't know until that day the 8th") | The Bazaar tab must not read as a full price picture once the Auction House replaces the Bazaar on Rulers of Kunark (2026-12-08); the rework waits on the Auction House's log lines. | built, then replaced by the Auction House rework of 2026-12-16 |
| 2026-12-02 | owner (relayed) | Auction House sales tracker (the client already holds the AH message text): "Don't plan it." Nothing can be done until release on Dec 8; it is not known whether AH data can be collected at all. The Bazaar tab may be retired eventually (the owner's speculation only), unknown until the 8th. | superseded: the Auction House was built 2026-12-16 (rows below) |
| 2026-12-16 | owner, on the Auction House mockup ("just have agents go and buil dita ll"; of its first version: "that's a LOT of noise, how about a slider instead of 4 million buttons for days?  or one of those [all\|30\|60\|ETc] things ... anyway to clean this up") | The tab becomes the Auction House tab and everything the Bazaar did stays. One ledger of his own sales, purchases and take-downs with plus and minus money and a running total, plus the trade chat offers, with Type and Direction, sortable and filterable; chat prices never counted as money; prices on the item; graphs; one quiet row of controls. Carry over saved searches, watches, pins, wish chips and kept prices. A "Something sold" alert, off. | built, seen in the e2e harness only: one ledger, prices on the item, graphs. Days count back from today, not from the log's newest offer. A search pinned before goes on reading trade chat only |
| 2026-12-16 | owner's decision on the mockup | Naming the sales made while away from a picture of his listings waits for a screenshot of that window. | built 2026-12-18 from a picture of the Merchant > Parcels window (row below) |
| 2026-12-16 | review (on the 900 px picture: the Direction cell cut "Taken down" to "Taken do...") | Every Direction word shows whole at 900 px, and the other short columns too. | built, seen in the e2e harness only; the e2e spec guards 900 px |
| 2026-12-16 | owner, on his own Auction House tab with the graphs under the ledger ("move graphs to top") | The graphs stand at the top of the page, over the list. | built, seen in the e2e harness only: tiles, graphs, then Ledger / By item; Hide graphs is remembered |
| 2026-12-18 | owner ("also if someone shows the auction window it will help us with items sold when offline"), on his picture of the Merchant window's Parcels tab | The picture read (the Event Log overlay's camera, the eqc capture macro, Paste screenshot, the picture inbox) knows the Merchant > Parcels window and reads each parcel: name, Qty, From, Sent, Note; a money parcel's platinum from `Money (Np)` and its sold item and count from `Sold <item> xN`; a `Purchased` parcel's item and Qty. The sales name the away sales in the ledger, the rest are added, a window read twice counts once, and the tab says how to name away sales. | built, not seen in the app: a read sale names the away sale of the same money picked up after it was sent; one with no match is added; a second read of the window replaces the first, and Undo takes a read back. The tiles say to read the window before you retrieve the money: a retrieved parcel leaves it, so a sale already picked up stays unnamed. All 14 rows of the owner's picture read right; the match itself was checked on made-up rows only |
