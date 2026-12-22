//! `Your <spell> spell has worn off of <mob>.` is one sentence for three facts: a charm ends
//! (`uncharm`), a hold ends (`cc` with `refresh`), or an ordinary debuff fades (`buffFade`). The
//! spell name decides (AGENTS.md, JOS-84). Two reversals were once guarded by evidence tables
//! (`FAMILY_EXCEPTIONS`, `NOT_A_HOLD`, retired 2026-08-25) and now hold by how the name lists are
//! written (`stems.rs`, `spelldb`): Solon's Bewitching Bravura is a mez by landing message and
//! really the bard's level-39 CHARM (JOS-200); both Largo's binding songs are movement debuffs, not
//! holds (JOS-225, settled by the log). This pins both through the parser, with the spell database
//! installed and without it.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use serde_json::Value;

fn parse(raw: &str, with_db: bool) -> Value {
    let p = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        with_db.then(eqlog::spelldb::shared),
        Some("Primitive".to_string()),
    );
    let mut ev = Ev::new();
    assert!(p.parse_event(raw, 0, &mut ev), "{raw}");
    serde_json::from_str(&ev.finish().to_string()).expect("JSON")
}

#[test]
fn largos_bindings_fade_as_debuffs_never_as_holds() {
    for with_db in [true, false] {
        // Owner log, tests/fixtures (Sun Jul 19): 81 of these whole-log for Melodic Binding.
        let ev = parse(
            "[Sun Jul 19 19:05:42 2026] Your Largo's Melodic Binding spell has worn off of a greater skeleton.",
            with_db,
        );
        assert_eq!(ev["kind"], "buffFade", "db={with_db} {ev}");
        assert_eq!(ev["spell"], "Largo's Melodic Binding", "{ev}");
        assert_eq!(ev["target"], "a greater skeleton", "{ev}");
        // The level-51 upgrade prints the same shape (the owner never reached it: 0 lines).
        let ev = parse(
            "[Sun Jul 19 19:05:42 2026] Your Largo's Assonant Binding spell has worn off of a greater skeleton.",
            with_db,
        );
        assert_eq!(ev["kind"], "buffFade", "db={with_db} {ev}");
    }
}

#[test]
fn solons_bewitching_bravura_ends_as_a_charm_not_a_mez() {
    // The song is sung by a bard in the owner's groups (`Enzee begins singing Solon's Bewitching
    // Bravura III.`, tests/fixtures, Thu Jul 30); its wear-off takes the family's one sentence.
    for with_db in [true, false] {
        let ev = parse(
            "[Thu Jul 30 18:28:12 2026] Your Solon's Bewitching Bravura spell has worn off of a gnoll.",
            with_db,
        );
        assert_eq!(ev["kind"], "uncharm", "db={with_db} {ev}");
        assert_eq!(ev["mob"], "a gnoll", "{ev}");
    }
}

#[test]
fn a_real_mez_still_ends_as_a_hold() {
    // tests/fixtures/w63-dazzle-break-vs-full.log
    for with_db in [true, false] {
        let ev = parse(
            "[Sun Aug 09 22:47:30 2026] Your Dazzle spell has worn off of a turmoil toad.",
            with_db,
        );
        assert_eq!(ev["kind"], "cc", "db={with_db} {ev}");
        assert_eq!(ev["refresh"], true, "{ev}");
    }
}
