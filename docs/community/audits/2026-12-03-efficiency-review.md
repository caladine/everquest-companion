# Efficiency review, part by part (2026-12-03)

The owner asked for "an efficiency review of the application part by part by many agents: data format, speed and performance, etc".
**Every finding was fixed the same day, refused, or is under "Left".** Code comments cite the numbers and part names ("efficiency
review 2026-12-03 #2", "Main process"), so they stay. Current figures and the rules that keep the app fast:
[areas/performance.md](../agent/areas/performance.md).

## The first ten, by number

| # | Finding | Fix |
| --- | --- | --- |
| 1 | The spell summary at boot compared 2,020 spells with about 17,000 messages: 1.5 to 3.6 s on main | Endings worked out once, bucketed by last word, 3 s after the window: about 0.1 s |
| 2 | `progression` announced itself every active second because only its clock moved | The clock is its own module, `logClock`; progression moves in 11% of active seconds |
| 3 | Joining log history rebuilt the archived side on every move | Folded once per context, only the live join per move. Combo is the exception: a correction made between two reads must apply |
| 4 | The quest item watcher rebuilt evidence and graph on every loot line, on any tab | Nothing is built until a new row could matter |
| 5 | Quest evidence and graph built three times | One per window, reused while what it read is unchanged |
| 6 | Each faction reader asked main to read up to 32 MB of the log | One ask per window; since 2026-12-05 the engine's `factionLog` answers |
| 7 | Every launch read all archive buckets again | A placed bucket is not read; each engine file is parsed once |
| 8 | The engine built its 19 MB state every minute to find nothing changed | Skipped on an unchanged revision; since 2026-12-05 only the changes are appended (areas/engine-and-log.md) |
| 9 | The engine looked at the log every 400 ms, even in a fight | Every 40 ms while lines flow |
| 10 | The scripts were not minified | The renderer is. Main and preload stay readable, see "Refused" |

## The parts code comments name

- **Main process:** a slider wrote the settings file on every input event (8.2 ms each): writes wait 400 ms, at most 2 s, and are
  flushed on every way out. The install folder's listing (3,257 names) is kept 2 s. Put back copies the log as a stream.
- **Bundled data:** main carried 17.6 to 18.4 MB of JSON and parsed it before the window. The files are read on first use, and
  `resistBaseline.json` is packed. One character outside Latin-1 makes V8 hold a whole script at two bytes a character, so the
  bundles are written as ASCII.
- **Startup:** `electron-updater` and `tesseract.js` load on first need; overlays are made after the main window's first paint.
- **Engine to screen:** combat has its own cursor, so a chat line no longer keeps the meters polling. One beat's cursors go to each
  window as one message, holding only the modules it watches. `slow-reads.log` names the module, its size and where the time went.
- **Wiki Gaps overlay feed:** the read itself is held (`holdMs`), not only the derivation.
- **Overlays and live tabs:** one timeout to the next deadline instead of a tick; rows keyed by content; only the part with a clock
  redraws each second.

## Refused, with the reason

- **Telling parked overlays to pause:** the polls already idle at 10 s, and every alt-tab back would show old numbers.
- **Mounting `lib/Tooltip` on hover:** MUI's Tooltip changes the anchor's place in the tree, so the anchor is mounted again; focus
  and typed text are lost.
- **The combat Timeline as a canvas:** changes how overlapping ticks look.
- **Minifying main and preload:** `errors.log` stacks and the error fingerprint (`file:line:func`) read those lines.
- **chokidar and electron-store as devDependencies:** `publish-release.sh` checks for `node_modules/conf` in the package.
- **Dropping language packs, and `compression: maximum`:** declined by the owner 2026-11-28 (plans/2026-10-28-open-items.md).
- **Shrinking the embedded JSON at engine build:** breaks the binary-reuse stamp. **Trimming `items.json` and `mobs.json`:** the
  engine passes the records on and would have to put the defaults back.
- **One window for all overlays:** breaks click-through, focus and placing.
- **Dropping the parsed archive segments from memory** (53 MB for four): several readers use them at any time.

## Left

- Combat answers are sent whole each time. The engine's `combat.live` view has no reader in the app.
- Main parses every engine reply and then copies it into each window: about 8 ms per 1 MB read.
- The main window's own engine connection gets every broadcast and uses only the spell search.
- Finished fights are not shrunk to summaries: 354 MB after a 97 MB log.
- Buffs diagnostics: the `messageOverlay` module announces itself on almost every buff landing. It matters only while that panel is
  open.
- A static table of the items with effects, made at build time, would spare main the walk over all items.
