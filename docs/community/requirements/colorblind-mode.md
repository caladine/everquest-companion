# colorblind-mode: what was asked for

Colorblind-friendly colours: a Preferences switch that redraws the app's good / bad colours for
red-green colour blindness, in the main window and the overlays. Newest at the bottom. Nothing
listed here is removed or narrowed without the owner's word (RULES.md, rule 19). Code:
`shared/goodBad.ts`, `theme/theme.ts`, `preferences/ColorblindSetting.tsx`; laws in agent/areas/app-ui.md
"Colours for good and bad".

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-04 | owner (via the coordinator chat, on the Factions red/green ruling) | "lets stick to red/green and they can click colorblind mode instead": the standard look keeps red for losses and green for gains; colour-blind players get a mode of their own. | built, not seen on screen: Preferences > Appearance > Colorblind-friendly colours |
| 2026-12-04 | owner | "yes sure might as well, i like your orange for red instead for colorblind mode but no idea what the standards are, i sort of like it all the time actually": a colorblind mode where losses are orange, on the common standard. | built: the Okabe-Ito set for deuteranopia and protanopia: good blue `#56b4e9`, bad orange `#e69f00`, caution yellow `#f0e442`. Off by default |
| 2026-12-04 | owner (via the coordinator) | The setting lives with the display settings, is persisted like them, applies live, and reaches the overlay windows; its helper text names the standard ("Blue and orange instead of green and red"). | built: kept per machine, live in every open window, with a sample line in the live colours |
| 2026-12-04 | owner (via the coordinator) | Theme-driven: every place that uses the success / error / warning tokens follows the switch with no edit of its own; hard-coded reds and greens that mean good / bad are routed through the tokens; class, damage-type and other identity colours stay. | built: what was converted and what was left is in agent/areas/app-ui.md "Colours for good and bad" |
