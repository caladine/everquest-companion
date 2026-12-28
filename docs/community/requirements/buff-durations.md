# buff-durations: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the buff and
debuff timer lengths; nothing listed here is removed or narrowed without the owner's word
(RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-27 | AnQueth, fork issue #4 | Whirl Till You Hurl's timer shows 24 s when the spin lasts 7.5 s (Color Skew likely the same). Times should come from the log, not the spell data, and be editable. | built |
| 2026-10-27 | owner | For issue #4: an option to calculate a spell's duration from the logs, and an option to override it by hand. | built: Automatic, From my log (the median of the last five clean casts, with no wiki floor) or Set it myself |
| 2026-11-19 | owner (the bug hunt of that day) | Four defects in buff durations: a saved choice did not move buffs already running (table and card showed two numbers); with "From my log" or one logged cast a card past its estimate read "~- left"; a typed duration changed what a mob's death taught the estimator and that outlived going back to Automatic; a typed 7.5 s showed as "8s" in the Durations table. | built, all four; holds already running followed 2026-11-23 (row below) |
| 2026-11-21 | owner ("if there are real bugs found fix them, why do you need to list them?") | The Automatic line says what the number is. | built 2026-11-21, not seen on screen: a death bound reads "At least this long (the target died with it on)" with a >= mark; a measured-shorter spell says so |
| 2026-11-23 | owner (bug hunt follow-up: real bugs get fixed) | A crowd-control hold already running keeps its old length after a saved choice. | built |
| 2026-11-23 | owner (bug hunt follow-up: real bugs get fixed) | A card with time left on its bar must not read "past estimate". | built, not seen on screen |
