//! A pet sentence that names no owner never deletes the pet's damage (pet-rules rule 2), and what is
//! kept goes to the right owner (small checks, 2026-12-29).
//!
//! `Sorry, Master... calming down.` shows the speaker is a pet, not whose. The row it had, "owner
//! unknown", was dropped from the fight and the zone stay, and only later hits came back.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::{CombatEngine, RosterSnap, RosterSource, SnapshotOpts};
use fold::event::Event;

struct Group;

impl RosterSource for Group {
    fn snap(&self) -> RosterSnap {
        RosterSnap::empty()
    }
    fn members(&self) -> Vec<String> {
        vec!["teskel".to_string()]
    }
    fn admitted(&self) -> Vec<String> {
        vec!["teskel".to_string()]
    }
}

/// (kind, name, total) of every damage row in the first zone stay.
fn stay(lines: &[&str]) -> Vec<(String, String, i64)> {
    rows_in(lines, "zs1")
}

/// The same for the stay or fight `id`.
fn rows_in(lines: &[&str], id: &str) -> Vec<(String, String, i64)> {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Orrinbel".to_string()),
    );
    let mut engine = CombatEngine::new();
    engine.set_player_name("Orrinbel");
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        assert!(parser.parse_event(raw, seq as i64, &mut ev), "{raw}");
        let ev = Event::from_json(ev.finish()).expect("a JSON object");
        engine.on_event(&ev, false, Some(&Group));
    }
    let opts = SnapshotOpts {
        selected_id: Some(id.to_string()),
        ..SnapshotOpts::full()
    };
    let snap = engine.snapshot(0, &opts, Some(&Group));
    (snap["selected"]["entities"].as_array().expect("entities"))
        .iter()
        .map(|r| {
            (
                r["kind"].as_str().unwrap().to_string(),
                r["name"].as_str().unwrap().to_string(),
                r["total"].as_i64().unwrap(),
            )
        })
        .collect()
}

const ZONE: &str = "[Fri Nov 20 20:00:00 2026] You have entered Kerra Isle.";
const MINE: &str = "[Fri Nov 20 20:00:10 2026] You slash a rock golem for 50 points of damage.";
const PET: &str =
    "[Fri Nov 20 20:00:12 2026] Zarartik slashes a rock golem for 300 points of damage.";
const CALM: &str = "[Fri Nov 20 20:00:20 2026] Zarartik says, 'Sorry, Master... calming down.'";
const PET_AGAIN: &str =
    "[Fri Nov 20 20:00:22 2026] Zarartik slashes a rock golem for 40 points of damage.";
const CLAIM: &str = "[Fri Nov 20 20:00:30 2026] Zarartik says, 'My leader is Orrinbel.'";

#[test]
fn a_pet_sentence_keeps_the_damage_on_the_owner_unknown_row() {
    let rows = stay(&[ZONE, MINE, PET, CALM, PET_AGAIN]);
    let want = (
        "other".to_string(),
        "Pet (Zarartik) - owner unknown".to_string(),
        340,
    );
    assert!(rows.contains(&want), "{rows:?}");
    assert!(rows.iter().all(|r| r.0 != "pet"), "{rows:?}");
}

#[test]
fn a_claim_after_the_sentence_takes_all_of_it() {
    let rows = stay(&[ZONE, MINE, PET, CALM, PET_AGAIN, CLAIM]);
    let mine: i64 = (rows.iter().filter(|r| r.0 == "pet")).map(|r| r.2).sum();
    assert_eq!(mine, 340, "{rows:?}");
    assert!(rows.iter().all(|r| r.0 != "other"), "{rows:?}");
}

#[test]
fn a_name_outside_the_games_pet_table_still_loses_its_row() {
    let hit = "[Fri Nov 20 20:00:12 2026] Undertow slashes a rock golem for 300 points of damage.";
    let calm = "[Fri Nov 20 20:00:20 2026] Undertow says, 'Sorry, Master... calming down.'";
    let rows = stay(&[ZONE, MINE, hit, calm]);
    assert!(rows.iter().all(|r| !r.1.contains("Undertow")), "{rows:?}");
}

#[test]
fn a_group_mates_pet_leaves_the_fights_an_older_pet_of_its_name_had() {
    let days = [
        "[Sun Nov 22 20:00:00 2026] You have entered The Ruins of Old Paineel.",
        "[Sun Nov 22 20:00:10 2026] You slash a rock golem for 60 points of damage.",
        "[Sun Nov 22 20:00:12 2026] Zarartik slashes a rock golem for 400 points of damage.",
        "[Sun Nov 22 20:00:30 2026] Zarartik says, 'My leader is Teskel.'",
    ];
    let lines = [&[ZONE, MINE, PET, CALM][..], &days[..]].concat();
    let older = (
        "other".to_string(),
        "Pet (Zarartik) - owner unknown".to_string(),
        300,
    );
    for id in ["zs1", "e1"] {
        let rows = rows_in(&lines, id);
        assert!(rows.contains(&older), "{id}: {rows:?}");
    }
    let mates = (
        "allyPet".to_string(),
        "Pet (Zarartik) - Teskel".to_string(),
        400,
    );
    for id in ["zone", "e2"] {
        let rows = rows_in(&lines, id);
        assert!(rows.contains(&mates), "{id}: {rows:?}");
    }
}

#[test]
fn a_charmed_mob_stops_being_yours_when_the_charm_wears_off() {
    let rows = stay(&[
        ZONE,
        MINE,
        "[Fri Nov 20 20:01:00 2026] You begin casting Beguile.",
        "[Fri Nov 20 20:01:03 2026] a gnoll pup has been charmed.",
        "[Fri Nov 20 20:01:10 2026] A gnoll pup hits a rock golem for 30 points of damage.",
        "[Fri Nov 20 20:01:20 2026] Your Beguile spell has worn off of a gnoll pup.",
        "[Fri Nov 20 20:01:30 2026] A gnoll pup hits a rock golem for 70 points of damage.",
    ]);
    let pets: Vec<i64> = (rows.iter().filter(|r| r.0 == "pet"))
        .map(|r| r.2)
        .collect();
    assert_eq!(pets, [30], "{rows:?}");
}

#[test]
fn two_of_your_pets_with_one_name_both_count_after_one_dies() {
    let rows = stay(&[
        "[Fri Dec 11 20:00:00 2026] You have entered Kerra Isle.",
        "[Fri Dec 11 20:00:10 2026] You slash a rock golem for 50 points of damage.",
        "[Fri Dec 11 20:00:11 2026] Zarartik says, 'My leader is Orrinbel.'",
        "[Fri Dec 11 20:00:12 2026] Zarartik slashes a rock golem for 300 points of damage.",
        "[Fri Dec 11 20:00:13 2026] Zarartik slashes a rock golem for 200 points of damage.",
        "[Fri Dec 11 20:00:14 2026] Zarartik has been slain by a rock golem!",
        "[Fri Dec 11 20:00:16 2026] Zarartik slashes a rock golem for 40 points of damage.",
        "[Fri Dec 11 20:00:20 2026] Zarartik told you, 'Attacking a rock golem Master.'",
        "[Fri Dec 11 20:00:22 2026] Zarartik slashes a rock golem for 5 points of damage.",
    ]);
    let mine: i64 = (rows.iter().filter(|r| r.0 == "pet")).map(|r| r.2).sum();
    assert_eq!(mine, 545, "{rows:?}");
}
