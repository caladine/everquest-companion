# branding: what was asked for

The Community Edition's logo and how the app credits the original author. Every request this area
has taken, newest at the bottom. Read it before changing the logo, the icon files or the credit
wording; nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

Files: the drawings are `build/logo/*.svg`; `npm run gen:icon` (`scripts/gen-icon.mts`) writes
every icon file from them; the credit wording is in the app's Preferences > Thanks
(`src/renderer/src/features/preferences/ThanksSetting.tsx`), the README (intro, License, Thanks)
and the landing page (`site/`, author section and footers).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner | Replace the original author's "EQC" tile with the Community Edition's own logo, everywhere. L1: the Waypoint Compass (option B of three drawn); keep the Wayfinder Lantern (option A) files beside it so a swap later is a one-file change. | built: `build/logo/compass*.svg` and `lantern*.svg`; the swap is the `MARK` line in `scripts/gen-icon.mts`, then `npm run gen:icon` |
| 2026-12-05 | owner | L2: no colour change; the app's own palette as the drawings already use (gold #d9b25f, blue #6fb3d2, near-black #0f1115). | standing |
| 2026-12-05 | owner | L3: the logo in every place: app window, taskbar, tray (its own multi-size .ico, so 125% and 150% displays get 20 and 24 px drawings instead of a blurred 16), the build icon electron-builder uses (also the installer's), README, docs, and the website (favicon and top bar). The hand-drawn 16 px drawing for 16 px slots. | built |
| 2026-12-05 | owner | No installer behaviour change: only the icon file swaps; electron-builder.yml nsis settings stay (no sidebar or header bitmaps, oneClick unchanged). | standing |
| 2026-12-05 | owner | L4: keep "Copyright © 2026 Josh Moyers" (FSL-1.1-MIT requires it; LICENSE text not edited) and make it obvious, kindly worded, which parts are his: the original app and code are his work and his copyright; the Community Edition builds on it, maintained by Kaltinril and contributors; the new logo is the Community Edition's own. In the app's About/credits place, the README, and the website footer. Short, warm, plain. | built: Preferences > Thanks, README, the site's author section and both footers |
| 2026-12-14 | owner, on Best in slot's credit to Almar's guides behind an (i) | "make sure we credit things like this in readme, about/thanks, and on the page, but behind the i is fine I suppose" | built, not seen on screen: one list, `src/shared/sourceCredits.ts`, drawn in Preferences > Thanks (names only) and in the README (with links); on the page the credit is behind an (i) or a hover |
| 2026-12-15 | owner, answering "should Daybreak's official patch notes be credited too?" (relayed by the coordinator) | yes, credit them | built: an entry in the same list |
