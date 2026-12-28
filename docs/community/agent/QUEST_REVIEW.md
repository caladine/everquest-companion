# Quest AI review

How AI agents check what our parser reads from the wiki's quest pages, and how their corrections (overrides) are kept. The checklist is
the `quest-review` skill (`.claude/skills/quest-review/SKILL.md`). Plan: `../plans/2026-12-01-quests.md`, "Q4 (revised 2026-12-02)" (D9 to
D20). Asks: `../requirements/quests.md`.

No script calls a model: the agent that runs the review spawns the readers and judges. The review sends the wiki nothing. The app never
calls a model.

## The rules

- **Rules first** (owner: "rely on scripting and repeatable code first, and the AI review override only if it finds serious issues"). A page
  goes to an AI reader only when a need signal says the parser may have misread it, or the page is new or changed. Every other in-era
  page gets a `rules` stamp, with no model.
- **New or changed is a signal of its own** (`pageChanged`): no stored review, or the page's revision moved since. Owner and log
  overrides never take it; a moved one is listed for a re-check.
- Haiku reads. A reading that only adds to the rules, and names only what the page states, becomes an override at once. Sonnet judges only
  a reading that contradicts the rules.
- **An override is tied to the page's revision** (`pageRev`), and an AI one also to what the rules read (`rulesHash`). A moved revision sends
  the page back. When the rules catch up, an AI override retires to a stamp.
- **A name that is not on the page is an invention and rejects the reading.** A name on the page that our data lacks is kept as the page
  writes it and listed as `unresolved`. A count the page does not state with the item is dropped and listed there too.

### The override policy

- **No override by default** (owner: "we want to eventually fall back to not using ANY override and use the WIKI guides"). Keep one only for a
  gross difference or something our parser cannot read, and say which in its `note`.
- After every delta, each override whose page moved is read again under this policy, owner and log ones too (`prepare --recheck`), and is
  retired, rewritten or kept. Nothing goes silently: `collect` prints a line for each. A flagged reading never replaces an owner override.
- **When the new reading loses steps an owner override carries** (`loss --base=main_community` shows it), put the owner override back
  from git and stamp it at the new revision with `owner --page=... --keep`. This checks it against the page and drops what the page no longer
  states. The epic pages have needed it more than once. Eye of Stormhammer's "Kill some Crushbone Orcs" is a real act and stays (owner).
- An AI override that is wrong, where the page and the wiki's other pages settle it, becomes an owner override: its fields with the one
  fix, and `loss` must lose nothing. A prerequisite the page states that an override dropped is put back (owner).
- **On a page that contradicts itself the newest edit wins** (owner), whichever section it is in. When neither side changed in a revision
  we hold, the page's Checklist wins. A witness (the owner's log) beats both. The judge file's `newerLines` (`questPageEdits.ts`, from
  `git blame` of the quest cache) says which lines are newer. Readers do not get it.
- The 16 epic pages were rewritten on the wiki on 2026-12-24. Their overrides say `by: "owner"` but an agent wrote them (the format has no
  other word for one written by hand) and the owner has not read them. What `loss` still prints for them is renamed, or gone from the
  page: Venril Sathir's remains and Dolgin Codslayer (Druid), Cazic's Skin, Mistletoe Powder and Kandin's Bag (Wizard).
- The new epic pages write "X appears" where the old ones wrote "to spawn X"; `questSpawn.ts` reads both. "Turns into" and "takes its
  place" are not read: write "to spawn X" in the override, or the graph puts the fight before the hand-in.

### THE BAR

Every difference between a reading and the rules has a weight (`compareReading`, questReviewCompare.ts; the reasons are in
[the audit](../audits/2026-12-05-quest-override-audit.md)):

- **SERIOUS** keeps the override's steps. **FACT** only: the override is field patches that never replace a rule step (`factPatch`,
  `override.stepFacts` keyed by the rule step's id). **MINOR** only: the page counts as `agrees`, and the differences are listed under
  "Patterns worth a parser rule".
- Only a SERIOUS or FACT contradiction goes to a judge. An override retires when nothing SERIOUS or FACT is left. Owner and log
  overrides are not held to the bar.
- Owner rulings: a hail to a known NPC is MINOR; a step that only says where a handed item comes from is MINOR; a page the no-step
  fallback draws right drops its override and keeps its gates and prerequisites; FACT fields ride as patches.
- Words to say, a standing or a danger that the rules state nowhere are SERIOUS.
- **A step the page needs is SERIOUS** (`questReviewNeeded.ts`, read from the wikitext):
  - its words to say are followed by "You have been assigned the task";
  - a sentence naming its NPC says something spawns or appears after the player hands, gives, talks, hails, says, asks or tells;
  - a sentence naming its item source says the item from elsewhere will not work.
- `compareFor` must pass the catalog's giver and items and the page's wikitext. Without them the bar cannot see the fallback or the
  needed steps.

### Facts put on a step after the reading

These are settled on the final steps, whoever read them, and stay outside `rulesHash`, so changing them moves no stored review. More rules:
[areas/quest-data.md](areas/quest-data.md).

- **`factions` and `warn`:** the rules fill them first (`questStepFacts.ts`) and the reader adds what they could not tie. A faction must be
  on the page. An amount the page does not state with it, or signed against the direction, is dropped and listed. So is a `warn` over 120
  characters or with a word of four or more letters the page lacks. A changed direction or amount goes to the judge. A reading that
  states no factions makes no claim. A kill's mob hits are never compared.
- **`warn` means something that can hurt the player** (owner). Every one is checked against a closed list of shapes (`questWarnTriage.ts`): an
  attack, aggro, KOS, being killed, guards that assist; items lost, eaten, stolen, consumed or not returned; no reward; all at once or same
  trade; a turn-in that fails; do not give; not while invisible or feigning; becoming attackable; a spawned enemy; a trap. Anything else
  becomes a quiet `note`, or goes when it is NPC dialogue. A new shape is a code change with a test (`tests/questPackWarnTriage.test.mts`).
- **`note`** (120 characters; two joined facts up to `NOTE_MAX`): a time, spawn, condition or place in the page's words. The owner wants /loc and
  place lines kept as notes.
- **`role`** on a line that names no NPC or item: `action`, `advice` or `story` (owner: "the app only needs to show ACTION items"). Never compared.
  The app reads it before its own rules (`src/shared/quests/questStepRole.ts`), and only on such lines, so reading a page again just for labels gains
  nothing elsewhere.
- **Story lines are left out, but their facts are kept** (owner: "filter them out, but make sure our AI agents extract anything important").
  READER.md says how; the app's filter is `src/shared/quests/questStoryNote.ts`. A writer's own tale gives facts, never steps.
- **A gate whose line names no faction** is named by rule after any override (`questGateFaction.ts`). The review's corpus is built without that, so
  readers see only what the page states. For a gate it leaves unnamed or names wrongly, write an override that states the faction,
  never a hand edit of the data.

## Before

- The data the review reads is current: the delta has run and `npm run build:quest-pack` after it (`wiki-delta.sh` does both).
- Any checkout works, since the quest cache and the pack are committed. Work on the delta's branch, or on a branch off `main_community`.

## The loop

```
bash scripts/community/quest-review.sh prepare            # current eras; prints batches, tokens, the next step
#  spawn one Haiku subagent per batch in scripts/sources/cache/quest-review/todo/BATCHES.json
bash scripts/community/quest-review.sh compare            # schema, names, compare; additive -> override
#  spawn one Sonnet subagent per batch in scripts/sources/cache/quest-review/judge/BATCHES.json
bash scripts/community/quest-review.sh finish             # collect + build:quest-pack + validate-data + tests
git add scripts/sources/quest-review docs/community/ai-usage/ledger.jsonl src/renderer/src/data/eqlegends/quest*.json   # by name, with the data commit
```

`prepare` flags (it refuses while a run is open, `run.json`):

| Flag | Means |
| --- | --- |
| `--era=classic\|nektropos\|kunark\|current` | default `current`: every era in play today |
| `--pages="A,B"` | titles or page ids, any era; read even without a signal |
| `--limit=N` | the neediest N |
| `--audit=N` (`--seed=`) | pages with no signal, picked at random, to measure the rules. Default 20, at most 10% of the pages selected and at least 5 |
| `--recheck` | also read owner and log overrides whose page moved, or that `--pages` names |
| `--fresh` | drop an open run |

- **The token figure `prepare` prints is only the page text.** Real use of the readers and judges together was 10 to 20 times that.
- One subagent per batch, all at once. Prompt for each, and nothing about the output's shape:

  > You are a reader for the EQ Legends Companion quest review. Read
  > `scripts/sources/quest-review/READER.md` (JUDGE.md for a judge) and follow it exactly. Your
  > work files: <the batch's files>. For each, write the JSON it asks for to its `outPath`
  > (`finalPath` for a judge) with the Write tool. Read nothing else, edit nothing else, no web,
  > no outside knowledge of EverQuest. Reply with one line per page.

- **Trap: never tell a judge to write empty lists.** A field it does not replace is left out of `final`; `"sayLines": []` once wiped 59 say lines.
- A retry says what the first output got wrong (left-out `handIns` or `factionGates`, a gate with no `standing`). That has fixed them.
- **To compare a page again with no model, use `prepare --audit=0` on its era without `--pages`.** A page named with `--pages` always goes to a
  reader. A page whose revision is the same but whose rules moved is compared from its stored `reading`.
- **A judge's ruling is kept over the raw reading.** When rules move, the stored override itself is compared (`carriedRuling`,
  questReviewDecide.ts). It is kept while every contradiction it has is in its `ruled` list. A new one sends the page to a judge.
- A page whose `{{Delete}}` tag gives a reason goes to no reader unless `--pages` names it. A bare `{{Delete}}` is reviewed like any other.
- `compare` and `collect` never throw a run away: a missing or malformed output flags the page and the rules stand. The next `prepare` picks
  it again when it has no stored review.
- Run it after every delta, before a release cut from it. Only if it cannot run does a release ship without it: a changed page then
  shows its rule-read version.
- A new reading writes new step texts, so players' ticks move. Do not read a page again for tidiness (areas/quest-data.md, "Reading a page
  again").
- Before a new era opens, its pages can be read ahead: `prepare --era=<era> --audit=0`, then the same loop. The data ships and stays hidden by
  the era rule. Kunark was done this way; the next era needs its name added to `ERA_ARGS` (questReviewSelect.ts).

## The report (`collect` / `finish`)

- Counts, need signals, the audit's error rate and what the rules got wrong on each audit page.
- `retired: <page>`: the rules now agree.
- **Every live override**: page, by, reason, revision, note, `unresolved` names, its eqlwiki edit link, then `wikiFix`, then one
  `wikiFix (spelling)` line per accepted misspelling. Hand these to the owner as the wiki edit list. Once the page is fixed the claim goes
  with the old revision.
- `unresolved` is advice, never a rejection. `not in our data`: usually a Wiki Gaps row, sometimes a spelling the parser should fold. Pass the
  names on; do not edit them away.
- `owner overrides to re-check`: not applied until stamped again or rewritten.
- `Patterns worth a parser rule`: a common pattern is a parser fix, not a pile of overrides.

## Owner overrides (D15) and the log witness (D17)

- **What a player reported outlives the page.** Put the fact in the owner's observations store (DATA_REFRESH.md, "The quest pack"), not only
  in the override. `tests/questReviewReports.test.mts` holds one test per report, and fails when an override's `note` cites a report with no test. `loss`
  does not see a name lost inside a step's text. Never delete such a test without the owner's word.
- Write a JSON file: `{ "override": { <fields: steps, handIns, factionGates, prereqQuests, giverLoc, sayLines, options, guideCuts, notNeeded> },
  "reason": "contradiction", "note": "...", "wikiFix": "..." }`, then
  `bash scripts/community/quest-review.sh owner --page="The Fiery Avenger" --file=<path>`. **It replaces the page's AI review:** state every
  field you want overridden. It is checked like an AI override.
- Page moved: `owner --page="..." --keep` checks it against the new page and stamps it again.
- Writing one from a stored override:
  - Leave out `order` (the array's position is the order). A step that keeps its `id` keeps players' ticks; a new step has no `id`.
  - A step `note` that is not the page's words is dropped.
  - Link stages by items: a step that takes nothing from the step before it hangs loose on the final hand-in. Check the drawn graph after
    `npm run build:quest-pack` (`buildQuestGraph`, as in `tests/questsOtherWays.test.mts`), then `loss --base=main_community`.
- What only a written override can state:
  - `loc` (`{ "y": ..., "x": ... }`) on a step, for two NPCs of one name (the Monk Epic's mad and sane Kaiaren). Both numbers must be on the page.
  - `group`: steps with the same number can be done in any order.
  - `container` of a combine. Without it the Bring list shows no container.
  - `notNeeded`: items the page links that the quest does not need; they leave the epic keep list. An item the catalog does not list is refused.
  - `guideCuts`: whole passages of the page's wikitext, word for word, that the Wiki guide leaves out behind one line saying so. Each must be on the
    page exactly once. It applies only at the override's revision. An override with a cut never retires by itself.
- `by: "log"` with `evidence` (log lines) is an override the owner's log proves. Evidence may hold only NPC dialogue, the player's own says, trade,
  loot, task and faction lines; chat is refused. Trust, on screen and in the pack: log, owner, AI, rules.
- Open: the log export (F4.9) that would write `scripts/sources/cache/quest-review/witness/<pageid>.json` for `compare` is not built. The engine's
  turn-in rows (`TurnInEvent.factions`, turnins.rs) and `questLogHits.ts` already tie a logged hand-in to its faction lines and step.

## Names our data spells otherwise

A reader writes a name as the page does. The pack resolves it with no model (`scripts/sources/questResolve.ts`).

- Order: exact, case, redirect, a link's `#fragment` cut, a leading article, singular or plural of the last word (items, NPCs), spacing and
  punctuation (zones), then spelling (`spellingKey`). The first step that finds anything decides. Two different records at one step are
  ambiguous, and the name stays unresolved.
- An NPC found by a looser spelling counts only when the quest's zones settle one page (`Mammoths` is not the Surefall Glade `Mammoth`).
- **A misspelling is shown by our record's name** (owner: "correct typo's and other issues the users put into the guide"):
  - An NPC or zone is written as the record's name in the shipped pack.
  - **An item keeps the page's spelling on the step**, because a graph node is keyed by its item's name and a rename would lose the player's tick.
    Its info carries `page` (our record) and `misspelt`, and the screen shows the record's name (`questItemShownName`).
  - No step id and no node key moves (`tests/questPackSpelling.test.mts`). The page's words stay under "The page says".
- **A slip no fold settles is a reader's claim** (`spellings`: `{ kind, page, means }`; `near` in the work file offers our close records). `page` must
  be on the page and `means` a record of ours. It must be `spellingClose`: word by word, each word is the record's or a slip that keeps
  its first letter (none in 4 letters or fewer, 1 edit up to 7 letters, 2 beyond, or the same letters moved). Otherwise it is dropped and
  listed.
- A faction keeps the page's spelling. Every lookup goes through `questFactionName` (src/shared/quests/questFactionNames.ts); each row of its
  alias table is proved by a committed source (`tests/questsFactionNames.test.mts`).
- What is left: `npx tsx scripts/quest-unresolved.mts`. Its last section lists the likely misspellings and the `prepare --audit=0 --pages=...` line that
  reads their pages.
- Open owner question: Bard Mail's NPC is `Tascar Tissleplay` on the page and `Tacar tissleplay` in our record.

## Parser rules, and their limits

Narrow on purpose. Do not widen one without listing every page it moves and reading each.

- **A combine whose result is handed in** (`questCombine.ts`): the result is the hand-in, not the ingredients. Left alone: pages whose steps hand
  items over, checklist pages, and pages of several quests (`... Quests`). A warning after the combine is no hand-in.
- **A combine's ingredients are its needs** (owner; `withRecipeNeeds`), from the result's one items.json recipe, when the line's own linked
  ingredients are all in it. Not reached: a combine whose line names no result, a result with no recipe, and a combine in prose.
- **A kill with its drops listed under it** yields them; the list lines are no steps, and a kill's drops are never its `needs` (`yieldLists`).
- The giver's position is read from the giver's own sentence (`is located at -206, -677`; `questInfo.ts`), in `/loc` order.
- A generic `Checklist` heading takes its part's name from the section above it (`questChecklist.ts`). A quest section with no checklist, on a
  page whose other sections have one, is read from its walkthrough (`questSectionSteps.ts`). Not reached: prose after a checklist, and `;*` lines.
- A capitalised name quoted right after an NPC link, with no verb of saying, is a nickname and not words to say.
- `{{X Era Inline}}` under a heading gives that part's steps their era (`questPartEra.ts`). The tab marks them "Out of era" and never hides them.
- "To spawn Renux" matches the quest's NPC Renux Herkanor by a short form (`questNpcShortForms`): the first word of 4 letters or more, no title,
  written with a capital, and opening no other NPC name of the quest. The capital and the unique word keep out "spawn the spirit".

## When the bar or the decide rules change

1. `bash scripts/community/quest-review.sh redecide` once (no model, any era). Every AI review at the page's current revision is decided again from
   what is stored. Only changed decisions are written. A ruling the moved rules contradict anew is listed for a judge; read those with
   `prepare --audit=0`, `compare`, the Sonnet batches it names, `finish`.
2. `npm run build:quest-pack`, then `npx tsx scripts/validate-data.mts`.
3. `bash scripts/community/quest-review.sh loss`.
4. Commit the changed review files and the pack by name.

**`loss [--base=<ref>]`** (default `main_community`) compares the rebuilt pack with the one at a ref. Run it after every `redecide`, parser rule or
review run. It exits 1 with a LOST line for a step, quest gate, prerequisite, hand-in, standing, words to say, danger or faction hit
that is gone. It only notes the rest.

- A LOST line can be right: a name the wiki changed, or a step the page no longer has. Read it against the page.
- It also runs the **sell-warning check** (`scripts/community/sell-warnings.mts`; owner), and so does `release-bump.sh`, which stops on it: every item
  the Latest release warns about before selling, against this tree. A lost one is either:
  - a fault: fix the rule or the reading;
  - right to go: read the page, then name it in `scripts/community/sell-warnings-accepted.json` with the release as `since` and the reason as `why`. An
    entry holds against that release only.
- **A loss a player would feel is asked of the owner before the release**, never put under known issues.
- A `look:` line is a name with no item page: mostly a page's wording, but some are items of the game (Broken Arrow), so read them.

## When `rulesHash`'s definition changes

`rulesHash` covers what the rules read, not how the files store it. Only when its definition changes, run
`bash scripts/community/quest-review.sh rehash` once and commit the re-stamped files. A flagged review with no stored reading is listed with the
command that reads it again. **Never run `rehash` to hide a change in what the rules read**: `prepare` compares that.

## Into the pack

The pack builder runs these in order, after the rule-read details:

1. `applyQuestReviews` (questReviewStore.ts): an override's fields replace the rule-read ones. Stale and retired overrides are skipped.
2. `withStoryTalks` (`scripts/sources/questTalks.ts`): a talk with verdict `story` in `scripts/sources/quest-talks.json` becomes optional and is hidden until
   "Optional steps" is on.
   - **After a delta a new talk has no verdict and is drawn.** Read the page and write page > step id > `{verdict, quote, why}`: `story` only when
     the page shows the quest works without it; `needed` when speaking gives, spawns, starts or moves something, or the step holds more
     than its talk; else `unclear`. Then `npm run build:quest-pack`.
   - A verdict lapses when the step's id changes or its quote leaves the page; `tests/questTalks.test.mts` names it.
3. `withPageWarnings` (`scripts/sources/questCautionPlace.ts`): the page's own warnings nothing else carries, so an override needs no `warn` for a sentence
   the page itself writes. After a delta run `npx tsx scripts/quest-warnings.mts`: what it lists as left out is shown nowhere.

## File map

Each file's header says what it does. The entry is `scripts/community/quest-review.sh` (also `npm run quest:review -- <stage>`), over
`scripts/quest-review.mts`.

- `scripts/sources/questReview*.ts`: `Schema`, `Validate`, `Text`, `Compare` (the bar, `rulesHash`), `Signals`, `Trim`, `Select`, `Decide`, `Run`, `Collect`, `Loss`,
  `Needed`, `Work`, `Store`.
- `scripts/sources/quest-review/<pageid>.json`: the store (committed). `READER.md`, `JUDGE.md`: the prompts.
- `scripts/sources/cache/quest-review/{todo,out,judge,final,witness}/`, `run.json`: scratch (gitignored; `collect` empties all but `witness/`).
- `docs/community/ai-usage/ledger.jsonl`: one line per run. `tests/questReview*.test.mts`: recorded outputs, no model.

## When something goes wrong

- **Work files must stay readable in parts** (`writeWorkFile`: one short line per value). A reader given a one-line file of 66 KB never saw the
  end of the page.
- `flagged: <page>: reader output malformed`: give that page to a new reader (`prepare --pages="<page>" --fresh` after this run's `finish`), or
  leave it to the next run.
- `item "X": not on the page`: the subagent invented or corrected a name. No override is written; the reading is stored.
- A zone written as a list is checked place by place.
- `the page or the rules moved since prepare`: run `npm run build:quest-pack`, then `prepare --fresh`.
- An override will not retire: the rules still read the page differently. The way out is the report's `wikiFix`, or a parser rule. An owner
  override never retires by itself: rewrite it, read it again with `--recheck`, or delete its file.
