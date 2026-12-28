# Reading game windows from screenshots

Read this before changing how the app reads a pasted or captured game window (item, Lore tab, spell, mob picture), the picture
folder, or tesseract's packaging. The currency window is in [held-counts.md](held-counts.md); what is done with a reading is in
[gaps-and-wiki.md](gaps-and-wiki.md).

Asks: [screenshot-to-wiki.md](../../requirements/screenshot-to-wiki.md). Plan and measurements:
`../../plans/BASICALLY_DONE/2026-10-20-screenshot-to-wiki.md`. Code: `src/main/shot/`, `src/shared/itemWindow.ts`.

## Rules

- Never guess a number. Two repairs are allowed, both measured: Weight's one decimal, and DMG against the window's own Ratio and
  Delay, and the player is told.
- Game art is never committed or shipped. The icon index is built from the player's own install.
- Every game screenshot the owner or a tester sends goes to `tests/fixtures/shots/` with a test (owner: "they should be saved into the
  repo for test images"). Screenshots of the app are not fixtures.
  Merchant > Parcels window: `parcels-window-one-sale.png` (Malkil, 2026-12-28; 936x254, one parcel on a selected gray row). Pictures of
  the game's map window are for the eye, not for reading: `../../screenshots/2026-12-28-map-dark-mode/`.
- An item name may be two OCR slips off, but never a changed digit, and never when another known name is as near. A capture files
  itself only on an exact name. A name that was not read asks; it never passes.
- A paste with nothing usable keeps nothing. A window paste replaces every window field, a Lore paste only the lore.
- The player's own files are never moved, renamed or deleted. Main writes only `.png` and deletes only files this run saved. No folder
  set means nothing is written.
- Capture has no global shortcut. It is triggered by the player's own line in the channel `eqc<name>`; `/echo` does not exist in this game,
  and a tell to yourself logs no text. It takes only a window titled exactly `EverQuest Legends` or `EverQuest`.

## Item windows and tiers

- A `+N` window's numbers are not the page's. `itemDelevel.ts` works back to +0 through `itemUpgrade.ts`'s own rules, never a copy.
  Several tiers of one item narrow it further: only +0 values that explain every window stay (`itemTiers.ts`). A +0 window wins.
- Weight rounds up to a tenth, so its +0 is often open and is marked as assumed.
- A filled exaltation slot hides its kind of effect from the page.
- A bracketed value on a spell window is the modified one and is never written. Reuse is never written: the window shows whole seconds.
- The Backstab line stays even where it equals DMG on a rogue's piercer: the wiki draws it anyway, and an explicit line wins when it
  differs.
- Trap: `shotChecks.ts` matches the words `itemWindow.ts` and `itemDelevel.ts` write, because kept readings hold the old sentences.
  Change a sentence and its pattern together.

## The reader

- OCR output is TSV, never `blocks`: a big window's tree overflows the worker message. Scale by area, about 3 megapixels; at 1x
  `DMG: 90` read as `920`. Input is an 8-bit gray PNG; BMP is slow.
- The icon box is placed from the words `Class:` and `Race:`, not from their line: OCR reads the icon beside the text as junk. Its size
  is the line pitch at `Race:`, because a long class list wraps.
- The best background match is the lowest score, never the widest margin. Trap: when every score ties near 600 the box is wrong, not
  the matcher; a clear win is under about 350.
- The font reader matches the game's own Arial 12 px and runs beside OCR on item windows (`fontReader.ts`, `fontMerge.ts`). An exact
  cell replaces OCR's words; OCR keeps its lines, boxes and order. Spell windows read the same with or without it. `I` and `l` are one
  bitmap, so the catalog's words choose.
- A piece of art fits `i`, `j` or `f` exactly at 1.5x. A cell over no OCR word therefore needs three characters and never makes a line
  of its own.
- The scale is not judged on the widest cell alone: that can be the title bar, whose shadow fits no scale.
- Tried and failed for Linux: drawing the letters from a font file (MEASURED.md, "The screenshot reader's font atlas off Windows").
- A list's selected row is white text on a flat grey bar (128), which OCR reads as junk. `levelBars` (`pixels.ts`) takes the bar to
  black and stretches its text; a picture with no bar comes back untouched. Only the Parcels reader uses it. The journal's hard cut
  (`journalPrep`) is no substitute there: it read `15010p` as `150100`.
- Never let OCR's rows decide whether the font reader runs: ask whether it is the window, not whether a row was read.
- The first letter beside a row's icon (`Money`) joins the icon, so that cell is often not exact and its amount is OCR's.
- The scrollbar's arrow can read as a digit after a count (`x158 1`). Its distance from the text tells it, not its letter.
- The title bar corrects the name only at 1x. At other scales it made names worse.
- Auto-find looks for a tab's yellow label and reads that word first. By shape alone, chat titles and map buttons outranked the tabs. A
  spell window has no yellow tab, so it has no anchor yet.
- Under tsx, an arrow function made inside a hot loop is three times slower.

## Checking a change

- Read every kept picture with both trees and compare name, stats and lore (the owner's picture folder and `tests/fixtures/shots`, about
  3 minutes for 200). For an icon-box change, compare the boxes first and read only where one moved.
- `tests/shotFontReader.test.mts` holds the accuracy figures; the other screenshot tests keep the OCR-only path, which is what runs off
  Windows. Icon tests skip without an install (`EQ_ROOT`).
- After any change to the tesseract lines in `electron-builder.yml`, or a new tesseract version, run OCR inside the packed app:
  `ELECTRON_RUN_AS_NODE=1 "<win-unpacked>/<app>.exe" <script>` with a script that requires
  `resources/app.asar/node_modules/tesseract.js` and reads a small PNG. tesseract.js under Node always loads the full core, so a build
  that kept only the `-lstm` cores could not read at all, and neither dev nor `npm test` shows it.

## Pictures on screen

- An open card's picture reloads only when the folder listing object changes. A save over the same name must call
  `refreshFolderPictures(true)`, or the old picture stays beside the new reading.
- The folder wins over the saved store: an entry whose file is missing from a listed folder is not held.
- Nothing in `shotPicture.ts` throws to the renderer, and every call clears its spinner on failure.
- An `<img>` from a Blob URL needs `blob:` in `img-src` in `index.html`. Nothing in the gate checks this.
