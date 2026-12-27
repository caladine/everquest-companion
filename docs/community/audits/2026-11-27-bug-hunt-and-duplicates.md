# Bug hunt and duplicate-purpose review (2026-11-27)

The owner: "kick off a series of bug hunt and duplicate code purpose review with different flavors of AI (haiku, sonnet, opus)
and then do a final review of those findings only with fable ... The duplicated purpose/code items should not be implemented just
identified, i need to personally review what each output change would be."

Everything confirmed was fixed, except what is under "Still open". The duplicates were shown to the owner as before and after
pictures, and the owner answered "lets do all the agent's recommendations". Code comments cite the ids (`dup-ui-a-7`).
Fixed ones they still name: `gear-1` (the Ammo card was empty while its item counted in the total), `gear-4` (clearing the Best in slot Level box),
`gear-5` (the caps pass put a bow in Range with no arrow), `logread-1` (the second opinion was cut from 20 s to 15 s).
How a hunt is run: [WORKFLOW.md](../agent/WORKFLOW.md), "Bug hunts that worked". The hunt before it:
[2026-11-19](2026-11-19-bug-hunt.md). Checked against the code on 2026-12-27, by reading.

## Still open

Each needs the owner's word or a real log first.

| Id | What | Where | Why it was left |
| --- | --- | --- | --- |
| gear-3 | After a reincarnation, 510 typed in Best in slot's "Your stat cap" is lost when the tab is opened again. 510 also means "not typed" | `bisPrefs.ts LEGENDS_STAT_CAP`, `BisTargets.tsx` | Only that field and "Attributes to the cap" are touched. Fix: store "follow the cap" as its own value |
| logread-2 | The watchdog's notes say an unknown engine status counts as live; `engineSaidLive` says not live, so the cap of 6 forgiven checks does not hold then | `dataServer/logReadState.ts` | Low harm. Counting null as live everywhere would end an engine in the middle of a starved read: count only the settled states (no character, read given up) |
| engine-1 | A mob fighting someone who left your group, or a name you removed, keeps your fight open and joins two pulls | `combat/state.rs engage_swing_at_ours`, `combat/routing.rs classify` | The wide member set is a decided rule (a member who left mid-pull stays recorded). The question is whether that person's damage may still open and extend your fight |
| engine-2 | A proper-named mob that first hit a stranger or a group mate's pet is recorded as a combatant, and then never joins the fight by swinging at the group | same function, `others.is_recorded` | Fix idea: a recorded name that swings at an admitted member or their bound pet is a mob. Case for `fold/tests/fight_pull_engagement.rs` |
| engine-3 | `/alt list` typed right after buying a rank of the first AA in the list may be cut in two, losing the AAs before the cut | `modules/leveling_aa.rs AaListRun::continues` | Never seen: the extra third block was measured for Pottery Mastery only. Needs a list taken right after buying Innate Eminence |
| prefs-1 | Shrinking the cursor ring to 20 or 22 px cuts a stroke of 11 or 12 px for good | `presencePrefs.ts normalizeCursorRing` | 1 to 2 px. The drawing caps the stroke by itself, so the cap here is not needed |
| dup-main-engine-6 | The engine's log list splits a log's name at the first underscore, its reader at the last, each with a written reason against the other | `engined/src/logs.rs`, `ingest.rs character_of`, `foldsink.rs server_of` | No real name has a second underscore. A copy named `eqlog_Name_server_old.txt` is read as character `Name_server` |
| dup-main-engine-5 | Files written to a temporary name and renamed with no flush first. After a power cut a spoken phrase or a voice DLL could stay broken, because both are trusted for existing | `speech/worker.ts`, `speech/vcRuntime.ts`, `eozPack.ts`, `imageCache.ts`, `userSounds.ts` | `writeFileDurable` takes text only: it needs a bytes form and a scratch name of its own per write |

Small things seen in the review of the fixes: the Best in slot Level box shows an out-of-range number until it loses focus; archive
segments older than `castOnly` count a bare Divine Aura, Stoicism or Rampage cast until refolded; the Combat timeline's `fmtClock` can print
`0:60`.

## Refuted: do not report again without new evidence

- **aa-5**, the unspent-AA alert swallowing the first crossing after a character switch: the module store empties first, so the first
  count of the new character is the baseline, as documented.
- **combat-1**, an overlay holding the previous fight's numbers after a new pick: it also keeps that fight's name and says it is slow to
  load. The hold is the owner's 2026-10-20 ruling.
- **combat-2**, the chart's band reading "others" when group members are in it too: as built (`requirements/meter-scope.md`).
- **dup-shared-1**, the two `compareVersions` disagreeing on prerelease tags: what's-new only ever compares plain releases. Each has its own
  rule for bad input, on purpose.

## Duplicates: what was decided

Merged into one (the ids are in the code):

| Id | The one home |
| --- | --- |
| dup-ui-a-1, dup-ui-b-3 | `lib/clickThroughHover.ts`, the click-through hover mode only |
| dup-ui-a-3 | `maps/respawnPins.ts` uses the Timers tab's order and words: seen, stale, due |
| dup-ui-a-5 | `useFollowingClasses`, for Exaltations and the Wish list too; per character |
| dup-ui-a-6 | `lib/StatTile.tsx` |
| dup-ui-a-7 | `shared/tableSort.ts` and `lib/useTableSort.ts`. AA keeps its third click back to the wiki's order; Gear, Loot, Gaps, Sky quests, Spellbook and Maps advice keep their own click rules or stores |
| dup-ui-b-1 | `lib/formatDate.formatAge`, in three styles |
| dup-ui-b-6 | `formatShortStamp`, 24-hour, and the engine's `display_time` prints the same |
| dup-ui-b-9 | `lib/TagChip.tsx`. Gaps chips keep their size |

Kept apart on purpose. Do not merge these:

- **The two gear comparisons (dup-ui-a-2, dup-ui-b-3).** The gear pair compares base with base; Best in slot scores both items at the
  slider's +N ("apples to apples"). They answer different questions. The gear card is a list of numbers, not the item window.
- **The event overlay's item card (dup-ui-a-8).** Overlays carry no MUI. All records have parsed stats, so the two cards agree.
- **Duration and coin texts (dup-ui-a-4, dup-ui-b-2, dup-ui-b-5, dup-shared-4, dup-shared-5).** `3:05`, `3m 05s` and `3m` are three spellings for three
  jobs, and so are the coin formats (trade chat, wiki text, a compact chip). The two `fmtDuration` share only a name.
  `formatRespawnDuration` must stay readable by the edit field's own parser, and `formatCoin` by `parseCoin`.
- **Two `wikiPageUrl` (dup-shared-2).** Never move all links onto `encodeURIComponent`: 337 item pages are `Page#Anchor` and need the raw `#`.
- **Slot lists (dup-shared-7).** The game's tokens and the wiki's are deliberately not reconciled: a join needs a hand-made, checked table.
- **`normalizeCooldownMs` and the import limit (dup-shared-8).** The editor has no upper limit; ten minutes is the limit for an import only.
- **Overlay text size and transparency (dup-main-engine-3).** Their first-launch rules differ because the old settings were written differently.
- **Item and mob knowledge in TypeScript and Rust (dup-main-engine-1).** The engine holds the corpus; the app owns the wiki fetch. Cards come from
  TypeScript. The engine's rows lack the Sky link, the reward role and the era tag, so it cannot answer the cards as it stands.
- **The spell file resolver (dup-main-engine-8)** is written twice so that both processes read the same file. Change both.
- Leveling's zone table and Maps' "Your best zones" (dup-ui-a-10): the owner asked for both, and they share the math.
- One small idiom each, not worth a helper: the link contexts (dup-ui-b-7), the store accessors (dup-main-engine-9), the two buff lists
  (dup-main-engine-10), the "Welcome to EverQuest" match (dup-main-engine-7), the drop rows (dup-ui-b-4), the chart readout and the tooltip
  (dup-ui-b-8), `formatBytes` twice (dup-shared-3).

Worth merging one day, no change on screen: the pointer plumbing in `DpsCurveHoverLayer` and `TimelineHoverLayer` (dup-ui-a-9); the edit-link
builders in `gapExistingPage.ts` and `gapRedirects.ts` (`gapUrls.ts` has no imports, so they can use it).
