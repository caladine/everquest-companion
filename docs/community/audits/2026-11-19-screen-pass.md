# Screens opened headlessly: what is left and what is settled (2026-11-19)

Eight screens were driven in the hidden test window at the default size, at 900x600 and at 125% text: Preferences (left menu), Skills, Timers, the
settings recovery notice, Sky Cleanup, Combat, Void motes, Bazaar watches and Buffs. 55 defects were reported and judged again by another
model. All that were real are fixed except the ones here.

**Never looked at this way:** the log archive card, Achievements and Factions, the "Reading log..." box and band, Maps, Wiki Gaps.

## Left until a player reports it

Owner, 2026-12-01, on small-window cut-offs: "ignore this until someone reports a bug". Do not ask again.

- Preferences, 150% text at 900x600: the Left menu card's two labels vanish and leave two steppers with no name.
- Skills, 125% text at 900x600: the list scrolls sideways and "Last raised" is cut.
- Void motes, 900 px wide or 125% text: the last columns are off to the side and rows grow tall.
- Bazaar item panel, 125% text at 900 px: the "Predicted today" column leaves the panel.
- Sky Quests at 900x600: the quest list scrolls sideways (seen while another fault there was fixed).

## Settled by the owner: do not ask again

- With the pet on "Its own bar", the chart's gold line is the player alone: "gold is for me, not group".
- A folded pet row prints another DPS than the header over it, because each has its own clock: "however pet is, should be fine now". The rule is in
  [meter-dps-clock](../requirements/meter-dps-clock.md).
- The Skills date wraps onto two lines in a small window: "it's fine".

## Refuted

- At 110% text the left menu gets a scrollbar in the default window. That is how text size works.
- The respawn dialog's Save stays off when the number in force is typed again. By design and tested.
- The Sky pencil's box is two pixels narrow for its largest number.
- Combat at 900 px with Group and no roster squeezes the note and the pills. The hover has the whole text.

## Worth keeping from the method

- MUI puts `top` and `left` for a Snackbar inside a breakpoint, so a plain `sx={{ top: 56 }}` loses. Say it per breakpoint, and measure the box.
- A field the engine reads from raw JSON can be missing from the typed message, and the engine's own tests still pass. It hit the respawn "several
  mobs share this name" switch. Compare a define's schema with what the app sends before trusting a fold test.
- The scripts that probed the small-window screens are on the branch `ui-probe` (`tests/e2e/zz-*.mts`), kept to show a defect again; never merge it.
