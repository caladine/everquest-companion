# Screenshot to wiki: the reader's facts and measurements

Built: item, Lore, spell, mob and currency windows by paste, drop or capture; the icon finder; the font reader on item windows. The rules
and traps are in [../../agent/areas/screenshots.md](../../agent/areas/screenshots.md), the asks in
[../../requirements/screenshot-to-wiki.md](../../requirements/screenshot-to-wiki.md). This page keeps what was measured and why the design is
what it is.

## Not built

- Item icons drawn from the player's own sheets across the app, in place of the bundled wiki icons (never decided).
- Capture of a spell window: it has no yellow tab label to find it by.
- The font reader on spell windows. Measured, not wired, waits on the owner (below).
- Not worth it: a target window (the log has name and con); a merchant window (stock and resells cannot be told apart).

## Limits the owner set

No tokens, no cloud, fast, open source only, no game art committed or shipped, no wiki request.

## Icons

- `lucy_img_ID` is the client's item icon number, named after the Lucy database. The wiki's file `Item <id>.png` is that icon.
- The client ships every icon: `<EQ>/uifiles/default/dragitem1.dds` to `dragitem379.dds`, 256x256, 6x6 cells of 40 px, column by column:
  **`id = 500 + (sheet - 1) * 36 + col * 6 + row`**. Most sheets are DXT5; 323 is DXT3; 9 and 302 are plain ARGB.
- 13,444 cells have art, ids reach 14143, and every `iconId` in items.json lands on art. 3 pairs are exact copies (3470/3471, 4448/4451,
  6853/6880) and 35 pairs nearly so. So the player always sees several matches, never one answer.
- Spell icons are `uifiles/default/Spells01.tga` and on, 40 px cells; a spell's number is field 76 of `spells_us.txt` (741 of 749 pages agree).
  Its description is `dbstr_us.txt` type 6 at field 86; 19,720 of 35,888 hold placeholders (`#1`, `@1`, `%z`), which the window's own numbers fill.
- Building the index takes 2.6 s (10.4 MB), a search about 40 ms.
- **The background must go first.** The item window's icon is unscaled at a fixed place on the window's rock texture
  (`wnd_bg_dark_rock.tga`, tiled 1:1). With the texture subtracted, Ruined Robe's icon 1126 scored 148 against 604 for the next; without it,
  it came fourth. On a see-through window the median colour of the crop's edge is the background.
- Tried and dropped: each icon's own mask slid over the picture (worse, and 14.6 s); a cut by brightness (keeps the right one, does not
  rank it first). The slot read from the window is a good fallback: 30 icons are on chest items.
- Recolours of one model (597 and 1104, Windstriker's bow) stay a near tie; the name settles it.

## First real screenshot

**The game's window is not the wiki's layout.** Two or three columns, long names (`Charisma:`, `SV. Magic:`), the slot as a bare word, the
name in red, an `Unmodified` line at the bottom. The mapping keys on labels, never on positions, because the layout differs per skin.

- Labels come from the client's strings (`eqstr_us.txt` 12999 to 13045): `End`, `End Regen`, `Dmg Bon`, `Rec Level`, `Req Level`, `Charges`,
  `Deity`, `Capacity`, `Size Cap`.
- The game draws a Lore tab only when the item has lore.
- A mote or fragment window prints three lines above Size: `Item Upgrade: 22`, `Item Max Tier: 8`, `Spell Upgrade: 256`. The wiki's pages carry
  the same lines in the same place.
- What OCR gets wrong, in every window: a lost decimal point (`Weight: 2.0` read as `20`, `Ratio 1.5` as `15`), `rn` as `m`, `III` as `lll`, a lost
  space in a name. The name is the weakest field.

## Other players' windows

- A character's skin is `UISkin=` in `UI_<char>_<server>_LO<n>.ini`; its files are in `uifiles/<skin>/`, and what is missing falls back to
  `default`. The install ships `default`, `default_light` and `default_modern`, each with its own backgrounds.
- How see-through a window is: `BGAlpha`, `BRAlpha`, `FGAlpha` in `eqclient.ini` (247 is nearly opaque).
- From a player whose window will not read, ask for the `UISkin=` line, the name of the skin's folder and whether it was downloaded, and the
  three alpha lines.

## The text engine

- **tesseract.js, not Windows OCR.** On small text Windows OCR read 22 to 69% of the lines, tesseract.js 93 to 99%.
- A hard black and white threshold before OCR cost about 17 points: keep the greys.

## Font reader (item windows)

Off Windows: MEASURED.md, "The screenshot reader's font atlas off Windows".

- It draws the player's own GDI Arial, 12 px, ClearType, and matches it cell by cell. A cell with a fit of 0.02 or less replaces OCR's words:
  right cells measured 0.0016 to 0.0173, art and other fonts 0.023 and up.
- Not this font: the title bar, the Tier label, a dim `Windstriker +10`. Those stay OCR's.
- **Accuracy,** 8 transcribed windows, 1,903 characters: the reader 0 wrong, the app's reading 4, OCR alone 42.
- **Time,** one window: 40 to 200 ms at UI scale 1, less than OCR beside it; 0.75 to 1.3 s at 1.5x, so a paste is up to 0.5 to 1 s slower.
- A scale the font does not magnify cleanly (0.91, 1.24 to 1.30) stops after about 0.2 s and OCR reads alone.

## Font reader on spell windows, measured

Six windows in `tests/fixtures/shots` (the four Burst of Flame ones and the two Mummy ones), 2,085 characters, 2026-10-29.

- Wrong characters: OCR 43, OCR and font together 17. **The page fields were the same, 61 of 61 right, with and without it**, because
  `readSpellWindow` absorbs the slips and takes the description's words from the install. The two Mummy windows fit no scale.
- What OCR slips on: the colon after `Cast`, `Resist`, `Target`; `burns` as `bums`; `I` as `|`; `1 sec (1 sec)` as `(11sec)`.
- Recommended: do not wire it now. Wire it (`shotIpc.ts readText` through `mergeFont`, as `readItemShot.ts` does) the day OCR gets a page field
  of a spell window wrong, or a spell has no description in the install. On its own worker it adds no wait (0.23 to 0.49 s beside 0.5 to 1.4 s).
