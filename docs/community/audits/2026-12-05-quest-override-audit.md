# Quest override audit (2026-12-05)

Which AI overrides of the quest review fix something a player needs, and which page shapes the rules cannot read. It gave the bar in
force now: [../agent/QUEST_REVIEW.md](../agent/QUEST_REVIEW.md), "THE BAR". Measured offline on 700 live overrides.

The owner's direction: "Remember we want to rely on scripting and repeatable code first, and the AI review override only if it finds
serious issues in our attempted step/node extraction".

## Left

- The page shapes marked "not built" below. Free prose (B2, B10) stays with the AI review.
- Before building one, count again with the scripts: the numbers here are from before B4, B7 and B9 were built.

## What was found

- The review works; the gap is the extraction. 376 of the 700 were on pages where the rules read no step at all: classic pages written as
  dialogue and prose.
- 196 of the 700 (28%) were not needed: 109 only restated or added detail, and on 87 pages with no steps the app's own fallback
  (`sparseTemplate`, one hand-in to the giver) already drew the quest right.
- The serious differences, most pages first: a missing hand-in (143), a talk that hands you an item (63), items missing on a hand-in (54), a
  missing kill (51), a new item to get (48), a wrong kind of step (47), a missing NPC (42), a missing combine (37).

## The page shapes behind the serious differences

"Alone" is the pages where this shape is the only cause, "touch" the pages it appears on. Both are upper bounds.

| # | Shape | Alone / touch | State |
| --- | --- | --- | --- |
| B1 | No steps, and the fallback draws the one hand-in | 87 / 87 | settled by the bar |
| B2 | Free prose, the act mid-paragraph: "The three skulls drop from [[an iksar outcast]], found in ..." | 73 / 189 | needs reading, stays with the AI |
| B3 | The NPC asks in dialogue: "I will need a Lizardscale Cloak and the three Runes of Scale" | 65 / 156 | refused: a prototype was right about 1 time in 15 (areas/quest-data.md). 101 of 180 ask lines name every item word for word |
| B4 | A sentence that opens with the act, on a line that is no list: "Hand him one [[Bird Whistle]] to get the [[Avian Key]]" | 55 / 189 | built |
| B5 | A list line outside a checklist (bullet, indented, numbered) | 27 / 67 | not built |
| B6 | A checklist line misread: plain-name lists after a link, "[[X]] by handing [[NPC]] 5 pp and a [[Y]]", two acts on one line | 23 / 71 | not built as one rule |
| B7 | A say line, then "You receive [[X]]" | 15 / 103 | built |
| B8 | Order only, tables, lines not found | 10 / 29 | |
| B9 | A combine and its ingredients | 3 / 88 | built (`questCombine.ts withRecipeNeeds`): the combine line's own links, else the result's one recipe |
| B10 | Items named on other lines: "Turn in all four blades to Vilnius the Small" | 1 / 13 | needs reading, stays with the AI |

## The owner's answers (2026-12-05)

- F1: a hail before a hand-in to the same NPC is MINOR.
- F2: a kill, loot or buy step that only says where a handed item comes from is MINOR.
- F3: a page the fallback draws right drops its override and keeps its gates and prerequisites as fields.
- F4: FACT fields (gates, prerequisites, faction hits) stay as patches over the rule steps.
- F5: rule order: combine, action sentences (B4), NPC asks (B3), say then receive (B7).
- F6: a combine is its own step, and its ingredients are its needs.

## Scripts

Kept as text in [2026-12-05-quest-override-audit/](2026-12-05-quest-override-audit/).

- Counting: `dump` (live overrides beside the rules), `classify` (SERIOUS, FACT, MINOR), `locate` (which wikitext line a step came
  from, and its shape), `patterns` (the shapes per page), `rank2` (the build order), `realism` (how many lines of a shape name
  everything), `combine`, `inspect` (examples of one category).
- The bar's proof: `bar-dry`, `bar-beforeafter`, `bar-facts`, `bar-handins`, `bar-warns`. `quest-review.sh loss` does this job now.

To run them again:

1. Copy them to a scratch folder and drop `.txt`.
2. Replace `'REPO/` in the imports with the relative path from there to the repo root.
3. From the repo root, Node 24, `node --import tsx`: `dump.mts <dir>/live.json`, then `classify.mts <dir>`, `patterns.mts <dir>`,
   `rank2.mts <dir>` (`REALISTIC=1` for shapes a rule can read), `realism.mts <dir>`, `combine.mts`.
