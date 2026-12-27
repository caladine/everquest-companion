# alert-presets: what was asked for

Every request the Alerts tab's ready-made presets (Suggest alerts, `src/shared/alertGroups.ts`) have
taken, newest at the bottom. Read it before changing a preset's trigger; nothing listed here is
removed or narrowed without the owner's word (RULES.md, rule 19). A preset a player already added is
moved only by a step in `src/main/data/alertDefMigrations.ts`, and only while it is still the copy
the app wrote.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-06 | owner (Malkil's log audit) | The "Tell received" preset never fires on the player's own AFK auto-reply echo (`You told Drywrought, 'Malkil tells you, 'I'm busy right now.''`), with a migration for saved copies of the preset if needed. Then: "AFK is not a MUTE mode": every incoming tell still fires, AFK or not; only the outgoing echo stops matching. | built 2026-12-06: the sender must be one word after the timestamp. Not covered, as before: an NPC speaking in the present tense (`Merko Quetalis`). A stored copy the player did not edit is moved, with its sound and cooldown |
