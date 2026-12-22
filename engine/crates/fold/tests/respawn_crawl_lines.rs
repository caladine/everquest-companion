//! Dungeon Crawls keep no respawn clock (owner, 2026-11-03: "dungeon crawls never respawn"; the
//! 2026-12-22 scan of other EQL apps' asks, theme 2: "turn off in crawls"). Over the owner's real
//! City of Mist crawl (`tests/fixtures/dc-mark-city-of-mist.log`, 2026-12-08, instance 31, the
//! crawl_kills fixture): `a vapor golem` is slain 11 times, minutes apart, which reads as gaps until
//! the completion line says the instance was a crawl.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::respawn::{RespawnModule, RespawnPrefs};
use fold::EqModule;
use serde_json::{json, Value};
use std::path::PathBuf;

fn lines() -> Vec<String> {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures/dc-mark-city-of-mist.log");
    std::fs::read_to_string(path)
        .expect("the fixture log")
        .lines()
        .map(str::to_string)
        .collect()
}

/// The module after `lines`, watching `a vapor golem`.
fn fold(lines: &[String]) -> RespawnModule {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Primitive".to_string()),
    );
    let prefs = RespawnPrefs::read(&json!({
        "watches": [{ "key": "a vapor golem", "display": "a vapor golem" }]
    }))
    .expect("prefs");
    let mut m = RespawnModule::new(0, prefs).with_me(Some("Primitive"));
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            m.on_event(
                &Event::from_json(ev.finish()).expect("a JSON object"),
                false,
            );
        }
    }
    m
}

/// The City of Mist mobs the learned store holds gaps for.
fn learned_here(m: &RespawnModule) -> Vec<Value> {
    m.snapshot()["state"]["learned"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|l| l["zone"] == "The City of Mist")
        .collect()
}

fn completion_line(all: &[String]) -> usize {
    all.iter()
        .position(|l| l.contains("You have completed the Dungeon Crawl"))
        .expect("the fixture's completion")
}

#[test]
fn before_the_completion_the_crawls_same_named_kills_read_as_gaps() {
    let all = lines();
    let m = fold(&all[..completion_line(&all)]);
    assert!(
        !learned_here(&m).is_empty(),
        "the fixture exercises the case: same-named kills a minute apart are gaps until the end"
    );
    assert_eq!(
        m.watch_rows(0).len(),
        1,
        "the watched golem's clock runs meanwhile"
    );
}

#[test]
fn the_completion_takes_back_every_gap_and_clock_of_the_crawl() {
    let all = lines();
    let m = fold(&all);
    assert_eq!(
        learned_here(&m),
        Vec::<Value>::new(),
        "nothing respawns in a crawl"
    );
    assert!(m.watch_rows(0).is_empty(), "no clock of the crawl is left");
}

#[test]
fn a_kill_after_the_completion_in_the_same_crawl_starts_no_clock() {
    let mut all = lines();
    let done = completion_line(&all);
    all.truncate(done + 1);
    all.push("[Tue Dec 08 14:21:50 2026] You have slain a vapor golem!".to_string());
    all.push("[Tue Dec 08 14:23:50 2026] You have slain a vapor golem!".to_string());
    let m = fold(&all);
    assert!(m.watch_rows(0).is_empty());
    assert_eq!(learned_here(&m), Vec::<Value>::new());
}

#[test]
fn a_private_instance_with_no_completion_keeps_what_it_taught() {
    let all = lines();
    let done = completion_line(&all);
    // The same run, its completion line dropped: an ordinary private instance, as before.
    let rest: Vec<String> = all
        .iter()
        .enumerate()
        .filter(|(i, _)| *i != done)
        .map(|(_, l)| l.clone())
        .collect();
    let m = fold(&rest);
    assert!(!learned_here(&m).is_empty());
}

/// Never one timer from two mobs (user asks, 2026-12-22, theme 2; EQB iss#180, a placeholder and its
/// named minutes apart): over the same real run, with no completion, every gap a mob learned is the
/// time between two deaths of that very name, back to back. 15 names die in it, many in the same
/// minutes.
#[test]
fn every_learned_gap_lies_between_two_deaths_of_the_same_name() {
    let all = lines();
    let done = completion_line(&all);
    let rest: Vec<String> = all
        .iter()
        .enumerate()
        .filter(|(i, _)| *i != done)
        .map(|(_, l)| l.clone())
        .collect();
    let m = fold(&rest);
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Primitive".to_string()),
    );
    // Each name's deaths in the instance (from its zone line on), in order.
    let mut deaths: std::collections::BTreeMap<String, Vec<i64>> = Default::default();
    let inside = rest
        .iter()
        .position(|l| l.contains("creating instance"))
        .expect("the instance");
    for (seq, raw) in rest.iter().enumerate().skip(inside) {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            let ev = Event::from_json(ev.finish()).expect("a JSON object");
            if let Some(name) = ev
                .str("name")
                .filter(|_| raw.contains("slain") || raw.ends_with(" died."))
            {
                deaths.entry(name.to_lowercase()).or_default().push(ev.ts());
            }
        }
    }
    let learned = learned_here(&m);
    assert!(learned.len() >= 2, "several names learned gaps");
    for l in learned {
        let key = l["key"].as_str().expect("key").to_string();
        let own = &deaths[&key];
        let between: Vec<i64> = own.windows(2).map(|w| w[1] - w[0]).collect();
        for gap in l["gapsMs"].as_array().expect("gaps") {
            let gap = gap.as_i64().expect("ms");
            assert!(
                between.contains(&gap),
                "{key}: {gap} ms is not between two of its own deaths"
            );
        }
    }
}
