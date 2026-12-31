//! Your damage over time keeps counting as yours while you are charmed or feared, when the game
//! prints your ticks with no caster (combat/feardots.rs).

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::{CombatEngine, SnapshotOpts};
use fold::event::Event;

/// Your damage in the zone stay, from (seconds, text) lines.
fn mine(lines: &[(u32, &str)]) -> i64 {
    let tz = Tz::get("America/Los_Angeles").unwrap();
    let parser = Parser::new(Clock::new(tz), None, Some("Orrinbel".to_string()));
    let mut engine = CombatEngine::new();
    engine.set_player_name("Orrinbel");
    for (seq, (s, text)) in lines.iter().enumerate() {
        let raw = format!("[Fri Nov 20 20:{:02}:{:02} 2026] {text}", s / 60, s % 60);
        let mut ev = Ev::new();
        assert!(parser.parse_event(&raw, seq as i64, &mut ev), "{raw}");
        let ev = Event::from_json(ev.finish()).expect("a JSON object");
        engine.on_event(&ev, false, None);
    }
    let opts = SnapshotOpts {
        selected_id: Some("zs1".to_string()),
        ..SnapshotOpts::full()
    };
    let snap = engine.snapshot(0, &opts, None);
    (snap["selected"]["entities"].as_array().expect("entities"))
        .iter()
        .filter(|r| r["kind"] == "you")
        .map(|r| r["total"].as_i64().unwrap())
        .sum()
}

const ZONE: (u32, &str) = (0, "You have entered Kerra Isle.");
const OWN: &str = "a gnoll has taken 100 damage from your Odium.";
const BARE: &str = "a gnoll has taken 100 damage by Odium.";
const LOSE: &str = "You lose control of yourself!";
const BACK: &str = "You have control of yourself again.";

#[test]
fn ticks_while_not_in_control_stay_yours() {
    let lines = [
        ZONE,
        (6, OWN),
        (8, LOSE),
        (12, BARE),
        (18, BARE),
        (20, BACK),
        (24, OWN),
    ];
    assert_eq!(mine(&lines), 400);
}

#[test]
fn a_tick_with_no_caster_is_a_strangers_while_you_are_in_control() {
    assert_eq!(mine(&[ZONE, (6, OWN), (12, BARE), (18, OWN)]), 200);
    assert_eq!(
        mine(&[ZONE, (6, OWN), (8, LOSE), (9, BACK), (12, BARE)]),
        100
    );
}

#[test]
fn another_mob_another_spell_and_a_dot_long_gone_are_not_yours() {
    let other_mob = "a rat has taken 100 damage by Odium.";
    let other_spell = "a gnoll has taken 100 damage by Venom.";
    assert_eq!(
        mine(&[
            ZONE,
            (6, OWN),
            (8, LOSE),
            (12, other_mob),
            (12, other_spell)
        ]),
        100
    );
    assert_eq!(mine(&[ZONE, (6, OWN), (8, LOSE), (30, BARE)]), 100);
}

#[test]
fn a_spell_a_stranger_has_on_the_mob_too_is_not_credited() {
    assert_eq!(
        mine(&[ZONE, (6, OWN), (7, BARE), (8, LOSE), (12, BARE), (13, BARE)]),
        100
    );
}

/// A death or a zone line can swallow the end of the fear: your next own tick is that end.
#[test]
fn your_own_tick_ends_a_fear_whose_end_was_not_printed() {
    assert_eq!(
        mine(&[ZONE, (6, OWN), (8, LOSE), (12, OWN), (18, BARE)]),
        200
    );
}
