# Requirements: the names your swings get on the Combat tab (special-attack lanes)

Engine: `engine/crates/fold/src/combat/others.rs` (`SpecialAttacks`), fed from
`combat/ingest.rs` (`You will now use ...` and the self `/who` row).

| Date | Asked by | Ask | Status |
| --- | --- | --- | --- |
| 2026-12-12 | player, relayed by the owner | "Flying Kick when I'm no longer on a monk": after a loadout swap away from Monk, the Combat tab still names the new loadout's kicks as Flying Kick (or Round Kick). | built 2026-12-13, not seen on screen: such a name counts only while the last own `/who` row holds a class that has the skill. It is held back, not forgotten, because the game keeps the choice across a swap. A swap the player never `/who`s is not seen (MEASURED.md, "Specials auto-fire") |
