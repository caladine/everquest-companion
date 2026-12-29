# pet-rules: what was asked for

Every request about whose pet a pet is, newest at the bottom. Read it before changing the pet
code; nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-19 | owner | Malkil's pet Xabantik was not on the meter, and four pets (Jasekab, Gebarn, Genober, Xekn) were listed as members of his group. "we need a set of rules that are smarter". | Five rules were proposed to him that night (below). |
| 2026-11-20 | owner | On the two open questions (show strangers' pets? may the engine infer an owner from summon timing?): "i'll go by your opinion for now on pets". | The opinion given him: a pet with no known owner gets its own row and is never dropped; an owner is inferred from timing only for a group mate, only when exactly one summoned just before the pet appeared; a leader line always wins. Batch 1 built 2026-11-20 (rules 1 and 2), batch 2 the same evening (rule 3). Rule 4 not reviewed. |

| 2026-11-20 | owner | "i've done pet who leader over and overr and over and it's not showingf malkils pet damge". | Fixed the same night: a leader line now also moves the pet's earlier damage in closed zone stays, from its first unowned action |

| 2026-11-20 | owner | Screenshot: Malkil's pet on no meter at all, "i've done pet who leader over and overr and over". | Fixed the same night: the pet's own Lifebite (`Zarartik hit Zarartik ... by Lifebite`) was read as a second pet of that name, which stopped all credit for good. A spell landing on its own caster is no longer evidence of a twin |
| 2026-11-21 | backlog (open-work plan) | Measure how often an inferred pet owner is right. | measured on 3 archives: 91 guesses, 25 right, 0 wrong, 57 with no later leader line, 9 not judged. All 25 are one group mate, so the rule is not shown for other owners or strangers' pets |
| 2026-12-02 | owner (relayed by the owner's coordinator chat) | From Rulers of Kunark (Dec 8) a player can hold several summoned pets in certain loadouts, and the engine kept one per player. Asked whether to wait for a real multi-pet log or build now from the stated rules: "make your best guess. We'll fix it on go-live day." | built as a best guess, not seen on screen: from 2026-12-08, by the line's own time, up to 3 summoned pets (`fold/src/combat/petcap.rs`); past that the one seen least lately goes; a death retires that pet only; a zone line keeps them all. A group mate's summons each explain one pet. What to check in play: Kunark readiness plan, item 17 |
| 2026-12-08 | owner (relayed by the owner's coordinator chat) | Build parsers from the game client's own message table instead of waiting for a logged line: "if we can get real data from eqstr_us.txt why not?" Applied to the pet limit lines. | built from the client text, not confirmed by a log line: your own `You cannot have more pets: you have N, and ... allow(s) M.` makes M your cap (in place of the 3) until a stance, invocation or Arte line; a group mate's pets keep the 3 |
| 2026-12-13 | owner | From the EQLogParser review ("kick off an agent to review [EQLogParser] … are we doing anything wrong"; `log-parsing.md`): a pet the game names after its owner (`` Brindle`s warder ``) was on no meter when the owner was a stranger, and yours waited for its first claim; a group mate's interrupted pet summon kept waiting 10 minutes for a pet. | built 2026-12-13, not seen on screen: such a pet (warder, pet, ward, familiar) goes to that owner from its first damage or miss line; a leader line or an existing tie is never overruled. An interrupted or fizzled summon stops waiting, and an interrupted charm arms no charm window |
| 2026-12-22 | owner, answering Q23 of the coordinator's questions ("sure") on the bug test of the competitor scan (row 14: a group mate's live pet with your pet's name is taken for yours, and its death can end your claim) | Support two live pets with the same name. | built, not seen on screen: a leader line that names another owner for your live pet's name records a twin; from then the name's lines go on one row, `Pet (X) - yours or <Other>'s`, until a line says whose pet survived a death. Lines before the twin's leader line stay yours. Rule 5 still holds (`agent/areas/combat.md`, "Whose pet it is") |
| 2026-12-29 | owner (three small checks, from the competitor scan) | Test the meter for several pets, a charm that has ended and pets with one name. | tested on the owner's log and by test: several pets, ended charms and one name are counted right. Two faults fixed, not seen on screen: a pet sentence with no owner deleted the pet's damage (rule 2), and a group mate's pet took the fights an older pet of its name had. No log with two of one player's pets out at once was found |

## The five rules proposed on 2026-11-19

1. Recognise pet names. A name from the game's summoned-pet table is a summoned pet: never guessed
   to be a player or a group member. BUILT 2026-11-20 for the group list (the buff-burst rung).
2. Never drop pet damage. A pet with no known owner gets its own row; when the owner is learned,
   that damage moves to the owner's pet row, including what came before. BUILT 2026-11-20: the row
   reads `Pet (Xabantik) - owner unknown`.
3. Learn the owner without `/pet leader`. When exactly one group member cast a pet summon and a new
   pet-named attacker then joins the group's fights, credit it to that member and mark it as
   inferred. Two members summoning at once stays unknown until a leader line. BUILT 2026-11-20
   (`fold/tests/pet_summon_owner.rs`). As built:
   - Waited on: a `begins casting <a pet summon>` line by someone on the group roster at that
     moment, for 10 minutes.
   - The guess is made when a table name with no owner swings (hit or miss) at something the group
     is fighting, the name first acted at least 2 s after that cast, and exactly one summon is
     waiting. Your own unanswered summon counts as a second one: the new pet may be yours.
   - The row reads `Pet (Jeber) - Malkil (guessed)` and what the pet did before moves into it.
   - A leader line or a claim replaces the guess and takes the row with it, whoever it names.
   - One summon explains one pet. A second summon by the same group mate ends their earlier guess.
     From 2026-12-08 (best guess, row of 2026-12-02): their summons wait side by side, up to 3, and a
     new guess ends only their guesses past 3, oldest first.
4. "Yours" ends. Your claim on a name ends when that pet dies, when you summon another, or when it
   names someone else its leader. PARTLY THERE already (death, succession); not reviewed yet. From
   2026-12-08 (best guess, row of 2026-12-02) "when you summon another" reads "when you summon a
   fourth": the pet seen least lately goes.
5. The leader line stays the strongest evidence. It overrides any inference, and a pet you have
   right now cannot be taken by a chat line. ALREADY SO (`fold/tests/ally_pet_reused_name.rs`).
   From 2026-12-22 (Q23) such a line about your live summoned pet records a second pet of that
   name instead of being ignored (`fold/tests/pet_twin.rs`); your pet stays yours.

## Limits the owner has not ruled on

- The table also holds names a player could pick (Karn, Garn, Kaber). A player with such a name
  who is in the group only by having been buffed is not listed until a join line, group chat, a
  stated membership or the owner's own add. Outside the group their row reads `Pet (Karn) - owner
  unknown`.
- A guess can be wrong: a stranger's new pet that joins the group's fight inside the 10 minutes,
  before the group mate's own pet has swung, is credited to the group mate until a leader line.
- A summon cast before the app started reading, or more than 10 minutes before the pet's first
  swing at the group's target, is not guessed: the pet stays `owner unknown` until `/pet leader`.
- An unclaimed pet's row is kind `other`, which the Group view hides. The opinion given the owner
  was "shown only while it hits your group's targets"; what is built is "shown under Everyone, and
  under Group once tied to a group member". Rule 3 is what brings a group mate's pet into Group
  without a leader line.
