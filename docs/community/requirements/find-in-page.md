# find-in-page: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

Ctrl+F in the app window: a find bar that searches the text on screen (`components/FindBar.tsx`, the pure
rules in `lib/findInPage.ts`). The game overlays do not get it.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-09 | owner | "can we add a find feature CTRL+F to let people search for text on the page, I was on the quest page and wanted to find a quest step but can't search" | built, not seen on screen: Ctrl+F opens a bar; Enter and F3 step, Esc closes; it stops at 1000 hits. Not `webContents.findInPage`: that matches the find box's own text and moves focus off the box. Limit, as in a browser: text not drawn is not found (a folded card, a sub-quest not expanded, table rows not drawn) |
