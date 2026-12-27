# Macros: the button boards

Read this before changing how macros are moved between buttons. Asked for in
[macro-editor.md](../../requirements/macro-editor.md). Reading the game's macro files:
[engine-and-log.md](engine-and-log.md), "The game's other files".

- Every move, swap and copy is one `moveButton` call, also between two loadouts, so it is one Undo step.
- A message with an Undo button that is the page's last step must pass the library it made to `ui.notify`. It then goes as soon
  as the library changes; otherwise its Undo would take back a later change.
- A drag can start in one grid and end in the other. Its state is one `useButtonDrag` over both, never one per grid. The same
  goes for what is open on a button (`useShelfPlacing`).
