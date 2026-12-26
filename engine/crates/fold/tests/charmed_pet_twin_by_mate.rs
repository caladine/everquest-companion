//! A group mate killing the other mobs of your CHARMED pet's name (2026-12-26). `<Mate> hits a fire
//! giant warrior` names your pet, so the line was dropped and the mate had no damage on the meter
//! while the charm was up. No player can hurt a group mate's pet, so the hit is on a hostile twin.

use eqlog::{Clock, Parser, Tz};
use fold::combat::{CombatEngine, SnapshotOpts};
use fold::{registered, ClusterDeps, Fold};
use serde_json::Value;

const CHARM: [&str; 6] = [
    "[Mon Nov 23 21:50:04 2026] Malkil invites you to join a group.",
    "[Mon Nov 23 21:50:08 2026] You notify Malkil that you agree to join the group.",
    "[Mon Nov 23 21:50:08 2026] You have joined the group.",
    "[Mon Nov 23 22:00:00 2026] You begin casting Allure.",
    "[Mon Nov 23 22:00:05 2026] a fire giant warrior has been charmed.",
    "[Mon Nov 23 22:00:10 2026] A fire giant warrior hits a spite golem for 10 points of damage.",
];

fn snapshot(lines: &[&str]) -> Value {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Drywrought".to_string()),
    );
    let mut engine = CombatEngine::new();
    engine.set_player_name("Drywrought");
    let mut f = Fold::new(registered(ClusterDeps::default()), i64::MAX).with_combat(engine);
    let mut text = [&CHARM[..], lines].concat().join("\n");
    text.push('\n');
    f.fold_bytes(&parser, text.as_bytes());
    let opts = SnapshotOpts {
        selected_id: Some("zone".to_string()),
        ..SnapshotOpts::full()
    };
    let engine = f.combat.as_ref().expect("the engine");
    engine.snapshot(0, &opts, f.registry.roster())
}

/// The total of the row whose name starts with this, if there is one.
fn total_of(snap: &Value, name: &str) -> Option<i64> {
    let entities = snap["selected"]["entities"].as_array().expect("entities");
    (entities.iter())
        .find(|r| r["name"].as_str().is_some_and(|n| n.starts_with(name)))
        .map(|r| r["total"].as_i64().unwrap())
}

fn fights(snap: &Value) -> usize {
    let all = snap["segments"].as_array().expect("segments");
    all.iter().filter(|s| s["kind"] != "zone").count()
}

fn pets(snap: &Value) -> usize {
    snap["ownPets"].as_array().map_or(0, Vec::len)
}

/// The mate's hits count, the pet lives through the twin's death, and that death closes the fight:
/// the next swing opens another.
#[test]
fn a_mates_hits_on_the_twin_count_and_its_death_closes_the_fight() {
    let snap = snapshot(&[
        "[Mon Nov 23 22:00:11 2026] a spite golem has been slain by a fire giant warrior!",
        "[Mon Nov 23 22:00:12 2026] Malkil hits a fire giant warrior for 300 points of damage.",
        "[Mon Nov 23 22:00:14 2026] Malkil hits a fire giant warrior for 200 points of damage.",
        "[Mon Nov 23 22:00:15 2026] A fire giant warrior has been slain by Malkil!",
        "[Mon Nov 23 22:00:30 2026] You hit a bat for 5 points of damage.",
    ]);
    assert_eq!(total_of(&snap, "Malkil"), Some(500), "{snap}");
    assert_eq!(fights(&snap), 2, "{}", snap["segments"]);
    assert_eq!(pets(&snap), 1, "{}", snap["ownPets"]);
}

/// The mate's damage over time was on the mob before you charmed it. With no twin seen it is your
/// pet it is on: no row, and no phantom twin.
#[test]
fn a_mates_tick_on_the_pet_itself_is_not_a_twin() {
    let tick = "[Mon Nov 23 22:00:12 2026] A fire giant warrior has taken 53 damage from Asp Venom Strike by Malkil.";
    let snap = snapshot(&[tick]);
    assert_eq!(total_of(&snap, "Malkil"), None, "{snap}");
    // Beside a live twin the tick counts, as any other hit of his does.
    let hit =
        "[Mon Nov 23 22:00:11 2026] Malkil hits a fire giant warrior for 300 points of damage.";
    assert_eq!(total_of(&snapshot(&[hit, tick]), "Malkil"), Some(353));
}

/// A mate a charm line has named can be made to hit your pet itself.
#[test]
fn a_charmed_mates_hit_on_the_pet_stays_dropped() {
    let snap = snapshot(&[
        "[Mon Nov 23 22:00:11 2026] Malkil has been charmed.",
        "[Mon Nov 23 22:00:12 2026] Malkil hits a fire giant warrior for 300 points of damage.",
    ]);
    assert_eq!(total_of(&snap, "Malkil"), None, "{snap}");
}

/// A pet whose charm was never seen is bound by its Master tell alone. A twin killed by a mate is not
/// that pet, and the pet's damage goes on counting.
#[test]
fn a_twins_death_keeps_a_pet_bound_by_its_tell_alone() {
    let snap = snapshot(&[
        "[Mon Nov 23 22:00:11 2026] a fire giant warrior has been slain by a fire giant warrior!",
        "[Mon Nov 23 22:20:00 2026] a rock golem told you, 'Attacking a spite golem Master.'",
        "[Mon Nov 23 22:20:01 2026] A rock golem hits a spite golem for 10 points of damage.",
        "[Mon Nov 23 22:20:02 2026] A rock golem has been slain by Malkil!",
        "[Mon Nov 23 22:20:03 2026] A rock golem hits a spite golem for 20 points of damage.",
    ]);
    let own = snap["ownPets"].to_string();
    assert!(own.contains("rock golem"), "{own}");
    assert_eq!(total_of(&snap, "a rock golem"), Some(30), "{snap}");
}

/// Outside the group: a player a heal on you proved gets the row, and an unproven one-word name does
/// not, because a named mob fighting your pet prints the same line.
#[test]
fn a_proven_strangers_hits_on_the_twin_count_and_an_unproven_names_do_not() {
    let hit =
        "[Mon Nov 23 22:00:12 2026] Scooba hits a fire giant warrior for 300 points of damage.";
    let heal = "[Mon Nov 23 22:00:11 2026] Scooba healed you for 100 hit points by Light Healing.";
    assert_eq!(total_of(&snapshot(&[heal, hit]), "Scooba"), Some(300));
    assert_eq!(total_of(&snapshot(&[hit]), "Scooba"), None);
}
