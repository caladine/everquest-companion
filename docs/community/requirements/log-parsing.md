# log-parsing: what was asked for

Every request about how the engine reads a log line (the parser, `engine/crates/eqlog`, and what
the fold does with a line it reads), newest at the bottom. Read it before changing the parser;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). Pet
ownership asks are in `pet-rules.md`, healing asks in `healing-meter.md`.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-13 | owner | "kick off an agent to review [EQLogParser] … are we doing anything wrong" (an independent log parser for live EverQuest, read as a reference only). Ruling the same day, after the review: "for now how about we document it all and not change anything beyond proven issues already found"; EQLogParser is written for live EverQuest, so only issues proven from the owner's own logs are fixed. | the review and everything not fixed: `plans/2026-12-13-review-queue.md`. Six proven issues fixed, not seen on screen, counted on the owner's logs (MEASURED.md, "EQLogParser review: six parsing fixes"): Riposte Strikethrough, a pet named after its owner, other casters' interrupted and fizzled casts (both `pet-rules.md`), heals over time with no healer and Critical Mend (both `healing-meter.md`), Double Bow Shot |
