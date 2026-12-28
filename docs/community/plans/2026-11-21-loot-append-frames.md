# Loot history: do not send it whole on each pickup

Step 1 is built: a pickup sends the main window and the XP overlay only the new rows (`shared/lootFrame.ts`, channel `getLootFrame`,
e2e `loot-append`). Not measured: the time before and after.

## Why

- Every window with a loot reader asked for the whole ledger at each pickup. At 110,000 rows that held main for 155 to 410 ms
  (MEASURED.md, "The engine against a large log"). The estimate after step 1 is 40 to 65 ms.
- The engine still rebuilds the ledger and main still parses it at each pickup, and the first load and the renderer's folds are as before.

## How it stays right

- Main keeps the last array. When the old rows are an exact start of the new ones, the window gets the rest; anything else raises `gen`
  and sends everything.
- A reply must match the `gen` and the exact array it was asked against, or two reads that race duplicate rows.
- A character switch, a rebuilt world, a null reply or a bad mark clears the mark. A cleared ledger that grew back to the same length
  fails the prefix check.
- Never use `seq` as the base: it follows every event.
- The rows are shared between pickups, so nothing may change them in place (a frozen-row test pins it).

## Later steps, each its own piece

2. Load the first read in pages of about 20,000 rows.
3. Incremental folds in the renderer, where measured.
4. Send only the tail from the engine (schema, codegen, ingest), decided after measuring step 1.

Open for the owner: **merged history has no size limit**; the 32 MiB gate sees only the engine's own reply. Pages are suggested: a hard
limit empties the Loot tab for players with archives, and keeping only the newest rows changes totals and drop rates.
