//! Your own swings and casts per fight (`combat/owntally.rs`, the Combat tab's Fight tips) off a real
//! log: `tests/fixtures/r1-kodiak-fight.log` is a level-15 hybrid killing three kodiaks in West
//! Commonlands, with a slow cast before each pull, Chaotic Feedback nukes, two fizzles, two resists
//! and concentration regained without an interrupt. Every number below was counted from the file by
//! hand (grep), not read off the engine.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::{CombatEngine, SnapshotOpts};
use fold::event::Event;
use serde_json::Value;

const LOG: &str = include_str!("../../../../tests/fixtures/r1-kodiak-fight.log");

fn folded() -> CombatEngine {
    let mut engine = CombatEngine::new();
    engine.set_player_name("Tester");
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        None,
    );
    for (seq, raw) in LOG.lines().enumerate() {
        let mut ev = Ev::new();
        if !parser.parse_event(raw, seq as i64, &mut ev) {
            continue;
        }
        let ev = Event::from_json(ev.finish()).expect("a JSON object");
        engine.on_event(&ev, false, None);
    }
    engine
}

fn snapshot(engine: &CombatEngine, selected: Option<&str>) -> Value {
    let opts = SnapshotOpts {
        selected_id: selected.map(str::to_string),
        ..SnapshotOpts::full()
    };
    engine.snapshot(0, &opts, None)
}

/// The fights of the snapshot, oldest first, as (id, own record).
fn fights(snap: &Value) -> Vec<(String, Value)> {
    let mut out: Vec<(i64, String, Value)> = snap["segments"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|s| s["kind"] != "zone")
        .map(|s| {
            (
                s["startTs"].as_i64().unwrap(),
                s["id"].as_str().unwrap().to_string(),
                s.get("own").cloned().unwrap_or(Value::Null),
            )
        })
        .collect();
    out.sort_by_key(|f| f.0);
    out.into_iter().map(|(_, id, own)| (id, own)).collect()
}

fn n(v: &Value, k: &str) -> i64 {
    v[k].as_i64().unwrap_or_else(|| panic!("{k} in {v}"))
}

#[test]
fn each_kodiak_fight_records_your_swings_by_outcome() {
    let snap = snapshot(&folded(), None);
    let f = fights(&snap);
    let melee: Vec<[i64; 6]> = f
        .iter()
        .map(|(_, o)| {
            [
                n(o, "swings"),
                n(o, "hits"),
                n(o, "crits"),
                n(o, "miss"),
                n(o, "parry"),
                n(o, "dodge"),
            ]
        })
        .collect();
    // swings = hits + every avoided swing; the log never names the hand.
    assert_eq!(
        melee,
        vec![
            [33, 19, 3, 11, 2, 1],
            [13, 8, 1, 5, 0, 0],
            [13, 5, 1, 7, 1, 0]
        ],
        "{f:?}"
    );
}

#[test]
fn the_slow_that_pulled_each_fight_is_one_of_its_casts() {
    let snap = snapshot(&folded(), None);
    let casts: Vec<[i64; 4]> = fights(&snap)
        .iter()
        .map(|(_, o)| {
            [
                n(o, "casts"),
                n(o, "fizzles"),
                n(o, "interrupts"),
                n(o, "resists"),
            ]
        })
        .collect();
    // Languid Pace begins 3 to 5 s before each fight's first line, so it reaches the fight through
    // the carry. The third fight regains concentration three times with no interrupt line: no
    // interrupt is counted, and none goes negative.
    assert_eq!(casts, vec![[6, 1, 0, 0], [3, 1, 0, 1], [4, 0, 0, 1]]);
}

#[test]
fn the_selected_fight_carries_its_record_and_your_usual_over_the_others() {
    let engine = folded();
    let ids: Vec<String> = fights(&snapshot(&engine, None))
        .into_iter()
        .map(|f| f.0)
        .collect();
    let first = snapshot(&engine, Some(&ids[0]));
    let sel = &first["selected"];
    assert_eq!(n(&sel["own"], "swings"), 33);
    // Your usual counts finalized fights only and never the selected one: the second kodiak.
    let usual = &sel["ownUsual"];
    assert_eq!(n(usual, "fights"), 1, "{usual}");
    assert_eq!(n(&usual["total"], "swings"), 13);
    // The zone stay states its own record and compares with nothing.
    let zone = snapshot(&engine, Some("zone"));
    assert_eq!(n(&zone["selected"]["own"], "swings"), 33 + 13 + 13);
    assert_eq!(n(&zone["selected"]["own"], "casts"), 6 + 3 + 4);
    assert!(zone["selected"].get("ownUsual").is_none());
}
