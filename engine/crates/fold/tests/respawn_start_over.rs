//! "Start over" on a watched mob (2026-12-22, the scan of other EQL apps' asks, theme 2: remove a
//! mob, reset a learned time): the watch's `since` forgets the clock of a kill before it and every gap
//! such a kill ended. Lines in the log's own format, the crypt caretaker of the owner's Sebilis
//! (`respawn_instance_lines.rs`), killed every 21m 30s in the open world.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::respawn::{RespawnModule, RespawnPrefs};
use fold::EqModule;
use serde_json::json;

const KILLS: [&str; 5] = [
    "[Mon Dec 14 20:00:00 2026] You have entered The Ruins of Sebilis.",
    "[Mon Dec 14 20:01:00 2026] You have slain crypt caretaker!",
    "[Mon Dec 14 20:22:30 2026] You have slain crypt caretaker!",
    "[Mon Dec 14 20:44:00 2026] You have slain crypt caretaker!",
    "[Mon Dec 14 21:05:30 2026] You have slain crypt caretaker!",
];

fn parser() -> Parser {
    Parser::new(
        Clock::new(Tz::get("America/Halifax").unwrap()),
        None,
        Some("Drywrought".to_string()),
    )
}

/// The ms of a line, as the fold reads it.
fn ts_of(raw: &str) -> i64 {
    let mut ev = Ev::new();
    assert!(parser().parse_event(raw, 0, &mut ev));
    Event::from_json(ev.finish()).expect("a JSON object").ts()
}

fn fold(lines: &[&str], since: Option<i64>) -> RespawnModule {
    let mut watch = json!({ "key": "crypt caretaker", "display": "crypt caretaker" });
    if let Some(t) = since {
        watch["since"] = json!(t);
    }
    let prefs = RespawnPrefs::read(&json!({ "watches": [watch] })).expect("prefs");
    let mut m = RespawnModule::new(0, prefs).with_me(Some("Drywrought"));
    let p = parser();
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if p.parse_event(raw, seq as i64, &mut ev) {
            m.on_event(
                &Event::from_json(ev.finish()).expect("a JSON object"),
                false,
            );
        }
    }
    m
}

#[test]
fn without_start_over_three_gaps_number_the_clock() {
    let rows = fold(&KILLS, None).watch_rows(0);
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].samples, 3);
    assert_eq!(rows[0].observed_ms, Some(1_290_000));
    assert_eq!(rows[0].gaps_ms, Some(vec![1_290_000; 3]));
}

#[test]
fn start_over_after_the_last_kill_forgets_its_clock() {
    let since = ts_of(KILLS[4]) + 60_000;
    assert!(
        fold(&KILLS, Some(since)).watch_rows(0).is_empty(),
        "no clock until the next kill"
    );
}

#[test]
fn a_kill_after_start_over_starts_a_clock_that_learned_nothing_yet() {
    // Forgotten between the 3rd and 4th kills: only the gap the 4th kill ended is after it.
    let since = ts_of(KILLS[3]) + 60_000;
    let rows = fold(&KILLS, Some(since)).watch_rows(0);
    assert_eq!(rows.len(), 1);
    assert_eq!(
        rows[0].samples, 1,
        "the gaps the 2nd and 3rd kills ended are forgotten"
    );
    assert_eq!(rows[0].observed_ms, Some(1_290_000));
    assert_eq!(
        rows[0].gaps_ms,
        Some(vec![1_290_000]),
        "the printed gaps are the ones that still count"
    );
}

#[test]
fn the_prefs_read_since_and_refuse_nonsense() {
    let read = |v: serde_json::Value| {
        RespawnPrefs::read(&json!({ "watches": [{ "key": "x", "display": "x", "since": v }] }))
            .expect("prefs")
            .watches[0]
            .since
    };
    assert_eq!(read(json!(1_700_000_000_000_i64)), Some(1_700_000_000_000));
    assert_eq!(read(json!(-5)), None);
    assert_eq!(read(json!("soon")), None);
}
