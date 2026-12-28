# test-hygiene: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-28 | owner | Count-pinned census tests force a test edit every time the wiki's counts change. | built: see the next row |
| 2026-10-29 | owner | Replace exact corpus counts with property checks or floors: "so that we are not saying 'oh, we had 400 spells, now there are 401, test failed' that's useless". | built: floors at 90% of the measured count (`tests/corpusFloor.mts`) or properties; token censuses and named-record pins stay |
| 2026-11-19 | the e2e run of the 2026-11-19 issue sweep, under the owner's 2026-10-18 word "fix the stale UI specs if it is quick" (test-neutering.md) | Four e2e checks went stale after deliberate app changes, and one Combat header row clips at 125% text size in a narrow window. | built |
| 2026-11-21 | owner (backlog, tradeskills plan) | Split the Tradeskills e2e spec in two and drop its special 480 s cap, keeping every check. | built: `tradeskills` and `tradeskills-log` |
| 2026-11-26 | owner | The gate is scoped to what a change touches, as the standing rule: "i want it to be as small of tests so we are not wasting my time". The full suite only before a release or on the owner's word. | standing: RULES.md rule 11, WORKFLOW.md, Gate |
| 2026-11-27 | owner | "we shouldn't be regression testing functions that produce values": e2e proves wiring, values are unit-tested over the function. | built; the rule is WORKFLOW.md, Gate, "What belongs in e2e" |
| 2026-11-27 | owner | Leaner debug info for the engine's debug builds (full info on demand), and clean the test build data only at a release: "delete only on a release ... that's when you clean up the test data". | built: `CARGO_PROFILE_DEV_DEBUG=true` gives one full run; the community-release skill's "After" step deletes the debug builds |
| 2026-12-28 | owner, on the GitHub test run | "We don't have Mac version, why is Mac test running", then "Turn it off". | built: `xplat-ci.yml` tests Linux only, and `tests/xplatCi.test.mts` keeps a Mac job out. How to put it back is in the Linux and Mac plan |
| 2026-12-28 | owner ("Start on what you can", on the list of known problems) | The character-switch-storm e2e fails now and then ("ZERO module deltas" sees 4 or 5): find out whether a player could see another character's data. | built: no other character's data was seen. The updates were the picked character's own, read to the end between two picks. The spec now checks whose data each answer and update is, instead of that there are none |
