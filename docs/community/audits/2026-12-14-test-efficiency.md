# Test and release efficiency audit (2026-12-14)

The owner: "I want us to be as efficient as possible without introducing bugs." The answer: there is no over-testing. A check costs 0.05 to
0.1 s. The time was in waits that could never come true, retries, an unoptimised engine build, and tests pinned to live wiki data.

Most of it was built the same day: a full gate went from 606 to 753 s down to 461 s. Test code cites the row numbers below ("audit 2026-12-14,
row 9"), "section 5" and "part E", so they are kept. How the suites run today: [WORKFLOW.md](../agent/WORKFLOW.md). "Left" was checked against
the code on 2026-12-27, by reading.

## How the end-to-end wall is made

`wall = (sum of the spec seconds) / 3 + (retries, run alone) + about 1 s`. It matched three full runs to about a second.

- A second cut from a spec saves a third of a second. A second of retry saved is a whole second.
- An extra launch costs about 3 s, and a spec's floor is about 3.8 s. Order and packing are as good as they get.
- Three at a time is right: `gear` took 1.67 times its own time beside others, and it and the switch storm failed under load.

## The rows

| Row | Finding | State |
| --- | --- | --- |
| 1 | Unit tests pinned to live wiki data went red on 9 of 10 deltas with no bug | built: property checks, and frozen pages in `tests/fixtures/wiki` |
| 2 | Quest review: one thinking block for eight pages, then a second pass | built: one page for each reader, a lower byte cap, the missing rules in `READER.md`. Rest: part E |
| 3 | Specs that failed under load and ran again alone | built: engines are told apart by parent process; `typeAndSettle` waits for the count to leave its old value |
| 4 | Four waits that could never come true | built |
| 5 | The engine tests are slow to run, not to compile | built: section 5 |
| 6 | `chat-archive` sits about 65 s in the app's own wait for the engine's once-a-minute write (`logArchive/engineBuckets.ts`) | left, the owner's call: a shorter wait under `EQ_E2E` is a change to product code. A player's own Archive click waits the same |
| 7 | Fixed sleeps that could wait on a condition | mostly built. Left: `table-fit` (0.5 to 0.8 s each), `epic-keep` (6 s), `engine-absent` and `engine-boots` (8 s each, the same claim twice), and the pet nudge in `overlay-sync` (about 20 s; stamping the summon 45 s back would halve it) |
| 8 | Unit suite: the same pictures and the same heavy data read again and again | mostly built. Left: the double OCR pass below; the gear index is built by about 20 files |
| 9 | Pictures nobody reads, windows shown on the desktop, a build check for each spec | built: pictures only with `EQ_E2E_SHOTS`, or once a spec is failing |
| 10 | `bosses-week` and `sky-filters` start on the PC's real game install, so their time follows the owner's log | left: a staged log would also make two skipped checks real. The portraits need the game's own files |
| 11 | `bis-sheet` measured one property 69 times | built: each width checks what only that width can show |
| 12 | No clock on check lines; a wait that ran out was silent | built. Left: `tests/e2e` is in no tsconfig, so a wrong argument there is never a compile error |
| 13 | The gate could not start before the version bump | built: `scripts/community/release-carry.mts` |
| 14 | Small specs that are mostly launch | not done, optional: about 15 s of wall for 12 merges, and a merged spec runs again whole when it flakes |
| 15 | Values checked through the UI that a unit test already pins | upkeep only: drop them when the spec is next touched, never before the unit test exists |
| 16 | Tests for the test's sake | `agentsDoc.test.mts` is gone. Do not add tests that only repeat a constant |

## Rules worth keeping

- **A test of a rule uses a small made-up corpus; a parser test uses a frozen page.** Live data is only for properties that hold for every
  row, and for floors. Those live checks earn their place: half the red deltas were real reader bugs (a thousands comma read as 1).
- **Never pin a live count, name, level or revision.** The same page pinned in several files makes one wiki edit several reds.
- **To find tests tied to live data:** run the unit suite once with yesterday's data files. What fails is tied, and is no bug.
- **Keep the tests that read source text.** They cost under a second in all, and each was written with the fix it pins. Write a new one only
  where no spec covers the wiring.
- **Keep the pins on storage keys, migration versions and the IPC scheme.** A rename there loses a player's setting.
- **To prove that nothing happens,** send a second line that does fire, wait for that, and then check the first raised nothing. Do not sleep.
- **A recorded time for a pooled unit file can be another file's.** Run the file alone before believing it is slow.
- Loading the catalogs is not a cost: `items.json` parses in 65 ms. Building the quest pack (8 to 11 s) and the gear index (about 1.6 s) is.

## Section 5: the engine tests

Seven of the heaviest test programs, the same tests, an idle PC:

| Build | Test time | Build time |
| --- | --- | --- |
| unoptimised | 107 s | 43 s |
| dependencies at `opt-level = 2` | 73 s | 51 s |
| our crates at 1 (chosen with the row above, `[profile.test]`) | 29 s | 91 s |

Not recommended: joining the fold crate's 59 test files into one program. Linking is not the cost; it would only save disk. The slow
property loops stay: they are the kind of test the owner wants.

## shotFontReader and the duplicate OCR pass

`shotFontReader.test.mts` reads each picture with and without the font, and `readItemShot` runs the same OCR pass both times, so half of the
passes are repeats. A test cannot remove this without copying product code. The clean way is an optional `ocr` reader in `ShotReaders`
(`src/main/shot/readItemShot.ts`), as `font` already is, with a remembering one passed by the tests. Estimate: 20 to 25 s of one file.

A disk cache of OCR results was considered and refused: a missing part of its key would give a stale reading that passes.

## Part E: the quest review's speed

Measured on eight pages, from the agents' own transcripts:

- 79% of the reader's time was thinking, and it grows with the work file: about 0.55 thinking tokens for each character. A page's time is set by
  its size, so the largest page is the floor (about 3 minutes).
- A batch of 111,005 bytes of wikitext ran into the 128,000 token output limit and lost a page it was writing. Thinking and output
  take about 1.2 tokens for each byte, hence the 48,000 cap (`questReviewSelect.ts`).
- One page for each agent costs more input tokens (about 44,000 for each extra agent), not fewer. It buys time.

Not done, each worth a measurement first:

- **The reader at low effort.** Compare on the same pages and accept only with no new serious difference. The reader dropped acts at medium too.
- **A smaller work file.** `links` and `task` are used by no instruction. The parser's `rules` are a fifth of the file and marked "for reference only";
  leaving them out may make readings differ more.
- **The judge names the reader's steps instead of typing them again.** 82% of what it wrote was a copy. A wrong id would be a silently wrong step.
- **The token figure is half of the truth:** `BYTES_PER_TOKEN` is 4 and work files measured 2.0. Thinking and output are not counted at all.

Not worth doing: pasting the files into the prompt (reading took 5 s of 519), or a shorter `READER.md`.
