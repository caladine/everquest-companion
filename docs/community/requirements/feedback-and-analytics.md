# feedback-and-analytics: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-20 | owner | The menu's Send feedback row ("Off in the community build") is removed or becomes "Open github issue". | built: "Open GitHub issue" opens this repo's new-issue page |
| 2026-11-20 | owner | The Feedback page in Preferences sends people to the owner's GitHub and asks them to open an issue. | built; the crash screen's and the engine failure card's "Report this" open the same page |
| 2026-11-20 | owner | Remove all code associated with feedback and usage analytics. | built. The probes only the reports read and six unused dev packages went too, on the owner's word. Kept because local features use them: the atomic file write, the error log's budget, the log tail reader, the `telemetry` key in old settings files |
| 2026-11-21 | owner (backlog) | Remove the explain skill's dangling reference to the deleted feedback-triage skill. | done |
| 2026-11-25 | owner | After a security review: remove the creator's leftover tooling we no longer use, like the AWS login ("strip A-C"; "if we can remove anything we are not using then lets do that"). | done. Kept: the link allowlist entry for the creator's repo, because the Thanks page and What's New link to it |
