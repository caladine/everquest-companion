# App review (2026-12-13)

Seven read-only reviewers over the whole app, 25 findings. Every confirmed one is fixed. What is left is three risks in how the app is built.

## Risks, not fixed

1. **The main window's page does more than its screen.** It plays the only alert sounds and speech, runs the respawn alert watcher, and
   publishes what the Quests, Wiki Gaps, Slayer, Spell set and Sky overlays show. A page that dies is loaded again, and a death over a minute
   later gets a reload of its own (`windowErrors.ts`). A second death within a minute asks the player: Reload or Quit (`pageDied.ts`). Until
   they answer there is no alert sound.
   Direction: move alert sound to its own window or to main.
2. **Four hand-kept copies of "read the whole state, follow the changes, read it again":** `lib/moduleStore.ts`,
   `overlay/useOverlayModule.ts`, `useWholeSnapshot` in BuffsOverlay and `useEventFeed` in EventLogOverlay, plus the world count in
   `useOverlayCombat`. Who gets a push depends on lists kept by hand (`MODULE_READING_OVERLAYS` and `CHARACTER_AWARE_OVERLAYS` in
   `worldRebuilt.ts`, `METER_OVERLAYS` in `serveDeltas.ts`). The rule for a log switch is shared (`overlay/logSwitch.ts`); the guard for the
   newest answer and the second ask after an empty one are only in the shared hook. Direction: one overlay hook with a whole-state mode, and the
   lists worked out from what each overlay reads.
3. **localStorage is both the way windows talk and a store of the player's work:** about 110 `setItem` calls and 16 `storage` listeners in the
   renderer, outside the settings store's backup, repair and share. A refused write or a lost profile loses Gaps' done marks and kept readings.
   Direction: move the player's work into main's store; keep localStorage for view settings and messages, with guarded writes that log.

## Refuted

- **`corpusFiles.readCorpus` throws when a bundled data file is missing.** Meant so: a build that forgot a file must fail loudly, not answer with
  nothing.

## Rules the fixes set

- A drop chance uses the item's whole ledger, whatever time slice is on, because the kills it divides by are all-time. It counts corpses, not
  loot lines.
- A surface that toggles one timer calls `watchRespawn(key, name)`. Writing the whole list back from a snapshot loses entries while the log is
  read.
- The spell table's memo is keyed on the file's stamp, not its path, in main and in the engine: a patch can rewrite it while the app runs.
- The archive capture asks `respawn.history { keys }`. It never swaps the live watch list.
- An overlay opened at launch goes through `setOverlayOpen`, or the main window does not know it is open.
