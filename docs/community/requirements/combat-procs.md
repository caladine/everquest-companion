# Requirements: proc counting on the Combat tab (procs list, PPM)

Engine: `engine/crates/fold/src/combat/procdetect.rs` (`add_spell_proc`, `AreaFirings`).

| Date | Asked by | Ask | Status |
| --- | --- | --- | --- |
| 2026-12-04 | contributor (fork pull request #22, alathon) | An area proc that hits several mobs is one firing for PPM, not one per mob hit (Lightning Strike is the example). Damage totals are unchanged, and two firings close together still count as two. | built 2026-12-04, not seen on screen. Limits: same-named mobs overcount; firings on disjoint targets within one second merge |
| 2026-12-22 | owner (via W4, the healing meter's cast/proc split; `healing-meter.md`) | The heal side of the procs list reads the meter's one cast/proc judgement (`combat/healorigin.rs`), so the two never disagree about a heal. | built 2026-12-22: ticks past the first of a cast (Vampiric Curse) are no longer procs, and a heal of a proc-only buff (Vampiric Embrace) always is. Damage procs unchanged |
