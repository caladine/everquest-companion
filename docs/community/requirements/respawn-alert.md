# respawn-alert: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-06 | ziplock9000 (fork #7); owner 2026-11-19 | A checkbox that sounds an alert shortly before a tracked mob respawns ("say 20s before"), the lead time configurable, the mob's name spoken. Owner: "that way we can get there as it spawns instead of after"; build it. | built 2026-11-19: "Alert before respawn" and its seconds on the Timers tab (off, 20 s, 5 to 300), firing the Alerts-tab alert "Respawn timer ending". Not built: a checkbox per mob. Only clocks in the zone you stand in alert (a default taken while the owner was away, his to change) |
| 2026-11-19 | owner (the bug hunt of that day: "do a big hunt review for other issues in our code, logic issues, code issues, intention for the feature issues. Fix things that you validate are real"; "continue to add unit tests") | Found in the fork #7 fix: typing 600 in the seconds box stored 60 (the last valid prefix); the Alerts tab's Test button on "Respawn timer ending" spoke the raw `{mob} {when}` tokens; ticking "Alert before respawn" did nothing, with no word, when the seeded alert had been deleted or switched off. | built: a note under the box says when the alert is missing or off and how to add one |
| 2026-11-21 | owner ("if there are real bugs found fix them, why do you need to list them?") | An alert that fired must not say it never fired. | built 2026-11-21, not seen on screen; Recent fires for these alerts came with the next row |
| 2026-11-23 | owner (bug hunt follow-up: real bugs get fixed) | App-signal alerts must show their fires in Recent fires. | built, not seen on screen: kept for the launch, 20 per alert. Ticking the box does not restore a deleted alert |
