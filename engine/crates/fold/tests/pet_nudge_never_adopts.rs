//! The pet-summon nudge coaches and never adopts (AGENTS.md, JOS-258): while its sentence is up, the
//! new pet is still unbound, and its damage is shown as an owner-unknown pet, never on your pet row.
//! The owner's own window (`tests/fixtures/p2-pet-arc-bound.log`, Thu Aug 06): `Kintaz's Animation`
//! at 12:35:43, and the new pet Jaber fighting from 12:35:47 with no claim until a tell at 12:43:12.
//! The timings are `combat/petnudge.rs`'s own tests; the live-only arm is
//! `the_pet_nudge_arms_only_once_the_tail_is_running` (combat/mod.rs).
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::{CombatEngine, SnapshotOpts};
use fold::event::Event;
use serde_json::Value;

fn window(from: &str, to: &str) -> Vec<String> {
    let path = format!(
        "{}/../../../tests/fixtures/p2-pet-arc-bound.log",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(path).expect("fixture");
    let lines: Vec<&str> = text.lines().collect();
    let a = lines.iter().position(|l| l.contains(from)).expect("from");
    let b = lines.iter().position(|l| l.contains(to)).expect("to");
    lines[a..=b].iter().map(|s| s.to_string()).collect()
}

fn feed(engine: &mut CombatEngine, parser: &Parser, lines: &[String]) -> i64 {
    let mut now = 0;
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            let ev = Event::from_json(ev.finish()).expect("JSON");
            now = ev.ts();
            engine.on_event(&ev, true, None);
        }
    }
    now
}

#[test]
fn the_summon_nudge_is_up_and_the_unbound_pet_is_not_yours() {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    let mut e = CombatEngine::new();
    e.set_player_name("Primitive");
    e.set_live();
    let lines = window("12:35:43 2026] You begin casting Kintaz", "12:36:20 2026]");
    let now = feed(&mut e, &parser, &lines);
    let opts = SnapshotOpts {
        selected_id: Some("zone".to_string()),
        ..SnapshotOpts::full()
    };
    let snap: Value = e.snapshot(now, &opts, None);
    let nudge = snap.get("petNudge").expect("the nudge is up");
    assert!(nudge["expiresTs"].as_i64().unwrap() > now, "{nudge}");

    let rows: Vec<(String, String, i64)> =
        (snap["selected"]["entities"].as_array().unwrap().iter())
            .map(|r| {
                let s = |k: &str| r[k].as_str().unwrap().to_string();
                (s("kind"), s("name"), r["total"].as_i64().unwrap())
            })
            .collect();
    assert!(
        !rows.iter().any(|r| r.0 == "pet"),
        "no pet of yours: {rows:?}"
    );
    let jaber = rows
        .iter()
        .find(|r| r.1.contains("Jaber"))
        .expect("Jaber's row");
    assert_eq!(jaber.0, "other", "{rows:?}");
    assert_eq!(jaber.1, "Pet (Jaber) - owner unknown");
    assert_eq!(jaber.2, 1_049);
}
