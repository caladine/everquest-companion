# Leveling

Read this before you change the Leveling tab, the Leveling guide, the reincarnation penalty, or before you regenerate the
Developer's route. Asks: [leveling-zones.md](../../requirements/leveling-zones.md),
[reincarnation-leveling.md](../../requirements/reincarnation-leveling.md),
[zone-history.md](../../requirements/zone-history.md). Measured facts: [MEASURED.md](../MEASURED.md), "XP per kill",
"The reincarnation penalty", "Zone experience modifiers", "Progression and world".

- [The developer's route is GENERATED](#the-developers-route-is-generated)
- [What the log gives](#what-the-log-gives)
- [Reading levels](#reading-levels)
- [Loadout swaps the log does not state](#loadout-swaps-the-log-does-not-state)
- [Rates](#rates)
- [Reincarnation penalty](#reincarnation-penalty)
- [Current trio and journey](#current-trio-and-journey)
- [Speed](#speed)

## The developer's route is GENERATED

`src/renderer/src/data/levelingDevRoute.json` holds final rates only: no character names, no dates per row, no log lines. Never edit
a row by hand; run the script and commit the whole file. It must match the developer's "My log" row for row (owner: "lower level stuff
should match exactly").

```
node --max-old-space-size=8192 --import tsx scripts/community/dev-route.mts --parity engine/target/release/parity.exe --scratch <dir> <archives oldest first> <live log>
```

- **Logs:** one character, the owner's main, never an alt. The archives `eqlog_<Char>_<server>_<from>_to_<to>.log.gz` oldest first, then the
  live log. Read only.
- **Archive to skip:** two archives cover Aug 12 to Oct 6. Pass the longer one, whose name ends in `_2` (the app's sealed segment
  reads it, and it holds 18 more minutes). Leave out the short one.
- **Parity build:** build it from the same tree first, `cargo build --release -p parity` in `engine/`. The script refuses a parity
  older than the engine files that turn a log line into the numbers.
- **It is incremental** (owner: "the ONLY time we need to recalculate is if we changed a core formula"). Folded pieces are kept in
  `%LOCALAPPDATA%/everquest-companion-dev-route/<Char>_<server>` (`--cache` moves it). A change to the guide's own code needs no rebuild. A
  change to the engine's parser or fold rebuilds by itself; `--full` forces it.
- Time on the owner's logs (5 files, 8 pieces): full 30 s at `--jobs 4`, 78 s at `--jobs 1`; no new log 4.3 s; one more day of log 12 s. Much more
  means the cache is not being reused.
- **Check before committing:** the span in `about` ends today, the rows match "My log" (`tests/devRouteLib.test.mts` holds the method), and
  the script warned of no dropped lines. Compare the level 49 rows with the committed file, because of the bug below.
- **Open bug:** adding a day of log can move the level a stretch is filed at. A run on the log to Dec 24 lost about 56 gold rows at
  level 49 (11 hours) and filed 4 Kunark group rows at level 19; the run of Dec 18 wobbled the same way. The committed file is the
  Dec 23 run. The run on the log to Dec 27 did it again: level 49 went from 23 to 12 hours of gold rows. Not committed.
- Why the pieces are joined before they are read: each piece read alone split a silent loadout swap too early when the login that dates it
  was in a later piece. The `window` option is never a way to read a log in parts.
- **Another player's data never ships** (owner: "use the data from malkil's for help during DEVELOPMENT"). No second route, and
  the button stays "Developer's route". It may be used as a reference while measuring.

## What the log gives

- **Party experience arrives from other zones.** A group fighting elsewhere pays the player wherever they stand (71 party lines
  in two minutes at a bank). Only a kill seen in the player's own zone within 30 seconds places experience there. The rest counts in
  the level's total and in no zone.
- **Only stated percents split a level** (owner: "if it doesn't show, it's so small it doesn't even matter basically"). Lines with no
  percent and the Dungeon Crawl reward count as zero. A level with no stated percent credits no zone.
- **The cap can state a percent**: at 50 a kill printed 0.6% to 2.2%. So "no percent" does not prove the cap, and a stated percent does
  not prove being below it.
- A zone stay does not end at a logout.
- Active time is the gaps of 10 minutes or less between experience lines and credited kills in one zone stay.
- Solo or group comes from the latest experience line's party word (owner: solo means nobody but a pet helps kill), never from a
  zone name that ends in "- Group".
- A group-mate often lands the killing blow, so a witnessed kill counts as the player's own experience.
- Archives folded before the engine kept a column (crawl completions, experience per kill, the `/con` level) do not have it until they are
  refolded. Without completions a crawl is timed by its first Reward Chest: 58 of 59 were right.
- The five crawls for a reincarnation token must be five different zones. The list of zones is `KUNARK_TOKEN_CRAWL_ZONES`.

## Reading levels

- **Ranges are labeled by the ding.** "a-b" holds dings a+1 to b, and the cap's own column is time at the cap. Never use the stated-level
  series of the zone history: it files a climb restarted at 11 under the loadout's highest level, which is how Befallen was
  recommended at 44.
- A ding is measured only when it is one above the last one, or a ding to 2 after a reincarnation.
- Time at a level nobody can know is left out, never guessed.
- A reincarnation's reset is not a class swap; the charts and the feed name them apart. Not done: the range readout's "class swap"
  count still includes resets.
- Every period at the cap counts toward the cap, not only the last (owner: "i've been 50 MULTIPLE times").

## Loadout swaps the log does not state

The game prints nothing on a loadout swap, so `levelingGuideSpans.ts` works out where one happened. The rules came from real nights that were
filed wrong. Replay these before changing them (owner's log):

- **Down from the cap:** split at the latest of the first stated percent, the last login, and one level back from the lower ding. On Nov 22, the
  first percent alone filed 3.6 hours and 45 motes of Plane of Hate at level 28.
- **Up before a reincarnation** (it needs a loadout at the cap): only that stretch is split. "No experience" is not the cap's shape: on Nov 11 a
  kill at 50 paid 2.2%.
- **Between two levels below the cap** (`swapBetween`): only when the sums from both sides, the longest pause and the change in percent per kill all agree.
  - Dec 5: ding 35, a swap, ding 26; 40 kills at 25 belong there.
  - Any line with no percent in between means a third loadout at the cap, so the stretch is left out (Nov 29 to Dec 1: 9.6 hours of cap
    play would have been filed at 9, 46 and 48).
  - Aug 16 to 17: the longest pause is a night's logout, but the percents changed 1.5 hours before it. The pause alone is wrong.

## Rates

- **Solo and group are never pooled** (owner: "that's not fair"). "Either" shows the better side with its badge. Old Major Potential rows with
  no side are the one exception.
- **Gold and Potential divide by active time**, never by the length of the stay (owner: "that same 20 mins should apply towards the other gold and
  potentials tabs, not 4 hours"). A visit that looted nothing is a rate of 0, not missing. Lake Nerius had 26 empty visits of 30: leaving them
  out said 7.2 an hour where the truth is 1.1.
- Typical drops outliers by 1.5 x the quartile range from four visits on, and drops nothing when both quartiles are equal. Known limit:
  among mostly empty visits it can still drop the one that looted.
- The best visit is the default (owner). At low levels a ding takes minutes, so no visit reaches the time minimum and the route keeps the
  zone before it.
- Rates are at base: the reincarnation penalty and experience events are divided out. An event line says so in its text; a plain line is
  divided only in an event's window of an old fold.
- Gold: a loot the player sold counts at that sale's price, oldest copy first; else at the player's own auto-sale prices; else nothing.
  Merchant sales are never counted a second time as coin.
- A hidden base zone name hides every difficulty of it. Filters run on the rows, before any view is built, so the views agree.
- `MapZoneHistory.tsx` is not shown anywhere and is kept (the owner has not ruled).
- Zone history rates are per active hour. The zone table's columns follow its own rate switch, but every sort uses the active hour.
- "Session" means since the last login the log states. A log with no logout is one session.
- The tab reads two copies of the progression: `live` for the stated level and the AA clock, and `prog`, throttled to 5 s, for the slice,
  the charts and the ledger. A new heavy read takes `prog`.
- In the two zone rate tables a row with no figure is last in both sort directions.

## Reincarnation penalty

The rule, the owner's words and the open point are at the top of `shared/reincarnationPenalty.ts`: 10% for each reincarnation of the loadout's most
reincarnated race or class, only for levels up to the cap it was made at.

- Never count per character. That read right on the owner's log only because the same three classes were reincarnated each time.
- The rank the log states also counts reincarnations from before the log began. Counting only those in the record gave x1.1 where x1.3 was right.
- The log states a loadout's race only when it reincarnates.
- Detected is the default; the player can override it. Measuring it from kills:
  - Compare one mob, level and zone with itself. Kills with a `/con` level pair only with each other.
  - **Count on the 10% steps, never take the clearest ratio** (the extra x8/7 in Refined zones: MEASURED.md, "The reincarnation
    penalty"). A kill is corrected for it only when its own key also paid the plain amount: 1.3 x 8/7 is nearly 1.5.
  - Mobs of one `/con` level do not pay alike (a Rosch Mas Gnoll about half a Tesch Mas Gnoll), so keep the zone in the key.
  - One percent paid by two different mobs at one level is the per-kill cap, not a pair.
  - Another player's kills are never a reference in the app (owner).

## Current trio and journey

- One checkbox, under My log only. With it off, the guide is exactly as without the feature; ticking it changes no other setting.
- **One counting rule:** a window (Since, or a run) trims the gaps at its edges and gives each gap's time to the level at its end, as with no
  window. It never splits again at dings. A level whose start is unknown never counts inside a window.
- The note's active hours cover every band, a column head only its own. On `e2e-leveling.log`: 6.22 h = 2.88 h in 40 to 50 plus 3.34 h at the cap.
- `shared/progressionAt.ts` is the one place that answers "which zone, mode and level at this moment".

## Speed

Owner's complaint: 700 to 1,200 ms for each view switch. The shared math takes 1 to 4 ms. The cost was reading the whole log's rows again on every pick
(about 85 ms), and drawing 600 to 3,600 table cells (48 to 266 ms, now 11 to 66). What keeps it fast:

- `useGuidePrefs` keeps unchanged parts of the settings as the same objects, or the log is read again on each pick.
- Heavy parts draw from the deferred settings and are `memo`; give them no inline functions.
- A heatmap cell is a plain `td` with a class. Never put an `sx` object on each cell.
- `guideFromLog` alone: 34 ms for 5,300 experience lines.
