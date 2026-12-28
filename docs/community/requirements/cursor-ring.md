# cursor-ring: what was asked for

Every request this feature has taken, newest at the bottom; rules in RULES.md, rule 19.

The ring itself (off by default, drawn only over the EverQuest window, size, thickness, colour)
predates this file; its rules are in `src/shared/presencePrefs.ts` and the "Cursor overlay" section of
`agent/areas/overlays.md`.

The owner's words, 2026-11-26: "ok, the curor thing is very plain. Can we have more shape options ?
diamond (45 degree rotated square ish) square, oval, and then 4 more things 1. user can upload an
icon (it can either be auto downsized if it's not a lot of code bloat, or, require it be a small
icon) 2. a simple quick NxN grid they can draw on like paint 3. a cross hair like thing, 1 vertical
line across the entire screen at the mouse posiiton, and 1 horizontal at the mouse position (they
can control line color and weight) 4. trail/particle affects". Then, the same day: "ok can we just
add more shapes for now". Then: "can we also control the offset, X/Y, with a demo showing the icon
and mouse ?" Then, the same day: "can you build in the other features now to the cursor, and can we
cal it cursor overlay instead of cursor ring?"

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-26 | owner | More shapes for the ring: diamond (a square turned 45 degrees), square, oval. | built, with rounded square, ring with a centre dot and double ring too; circle stays the default |
| 2026-11-26 | owner | The player can upload an icon to use as the cursor mark, auto downsized if that is not much code, or else required to be small. | built: up to 5 MB, downsized to fit 64 x 64, never upscaled; colour then tints only the trail |
| 2026-11-26 | owner | A simple NxN grid the player can draw on, like Paint, to make their own cursor mark. | built: 8 to 32 cells a side, kept so Edit reopens it |
| 2026-11-26 | owner | A crosshair: one vertical line across the whole screen at the pointer and one horizontal line, with the line colour and weight the player's to choose. | built: a switch of its own, off by default, with or without the shape; weight 1 to 8 px. The lines span the EverQuest window, so the whole screen only in fullscreen |
| 2026-11-26 | owner | Trail / particle effects behind the pointer. | built: Off (default), Trail or Sparkles, in the shape's colour |
| 2026-11-26 | owner | Control the X/Y offset of the mark from the pointer, with a demo showing the mark and the mouse. | built: -60 to +60 px, with a sample that shows the mouse arrow |
| 2026-11-26 | owner | Call the feature "cursor overlay" instead of "cursor ring". | built in every word a player sees; the code keeps "ring", and the search still finds it |
| 2026-11-27 | owner | "add a toggle button to turn the mouse overlay features on/off so the user can add it. Should go in a hotkeys area, but also show the hotkey on the mouse overlay preference tab". Then, the same day: "everything should be where it is, but also in hotkeys". | built: a hotkey, off until set, in Preferences > Hotkeys; the Cursor overlay tab shows it. Two actions never share a key |
| 2026-11-28 | owner | The button that clears a set hotkey reads "Clear hotkey" instead of "Turn off". | built, for every hotkey |
| 2026-12-05 | owner | The cursor overlay was the biggest cost while playing (about 13% of one core while the mouse moved, resource diet C1): "see if you can reduce that ... and also, can we draw a max of N times per second say 30 or 60? this isn't a FPS game so they don't need 120FPS on a mouse overlay cursor ring right?" Keep its look, size, colours, click-through, every monitor and scale, its hiding and its settings. | built: the shape sits in a small window that moves with the pointer, at most 60 times a second; the ring's drawing went from 6.8% of a core to under 1%, the app's own share rose to about 4%. The crosshair or a trail needs the game-sized window and costs more |
| 2026-12-05 | owner | "let users set it to 15, 30, 45, 60, or screen repeat rate?" (the overlay's move cap, after the row above). | built: "Moves per second" under Trail, 60 by default. Match my screen tops out at about 125 a second, because the app reads the pointer every 8 ms |
| 2026-12-28 | owner: "Start on what you can", on the list of known problems | Shrinking the ring to its smallest size cut 1 to 2 px off a thick stroke for good. | built, not seen on screen: the thickness stays as picked; a ring too small for it is drawn with the most it can hold |
