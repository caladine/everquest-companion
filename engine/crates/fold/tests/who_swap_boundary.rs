//! A `/who` row is ground truth at its timestamp, and no merge may outrank it (AGENTS.md, JOS-287;
//! `merge_boundaries` / `resolve_group` in `modules/combo/intervals.rs`).
//!
//! `tests/fixtures/cw7-who-swap-boundary-aug12.log` is five small ranges of the owner's log: the
//! Aug 06 ding, four self `/who` rows, and the Aug 12 re-roll ding (50 to 11). The re-roll dinged
//! downward, so its level-drop window opened six days back at the Aug 06 ding and covered all four
//! row cuts. Before the fix the merge read that group as one swap dated twice and kept one boundary
//! where there were four, stating `PAL/RNG/SHM` back over two rows that said otherwise.
use fold::modules::combo::ComboModule;
use fold::{Defines, EqModule};
use serde_json::Value;

const TZ: &str = "America/Los_Angeles";

fn at(stamp: &str) -> i64 {
    eqlog::Clock::new(TZ.parse::<eqlog::Tz>().unwrap()).parse_eq_timestamp(stamp)
}

fn intervals() -> Vec<Value> {
    intervals_with(&Value::Null)
}

/// The intervals under these user corrections (`Value::Null`: none).
fn intervals_with(corrections: &Value) -> Vec<Value> {
    let path = format!(
        "{}/../../../tests/fixtures/cw7-who-swap-boundary-aug12.log",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(path).expect("fixture");
    let parser = eqlog::parser_for("Primitive", TZ.parse::<eqlog::Tz>().unwrap());
    let classes = (parser.spell_db())
        .map(fold::modules::combo::evidence::spell_class_index)
        .unwrap_or_default();
    let mut combo = ComboModule::new(classes, 0);
    for (seq, raw) in text.lines().enumerate() {
        let mut ev = eqlog::event::Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            combo.on_event(&fold::event::Event::from_json(ev.finish()).unwrap(), false);
        }
    }
    combo.define(corrections);
    combo.snapshot()["state"]["intervals"]
        .as_array()
        .expect("intervals")
        .clone()
}

/// The classes an interval states, slot by slot (each slot is a single stated candidate here).
fn classes(i: &Value) -> String {
    (i["slots"].as_array().unwrap().iter())
        .map(|s| s["candidates"][0].as_str().unwrap().to_string())
        .collect::<Vec<_>>()
        .join("/")
}

/// A loadout is a set: the picker keeps click order and `/who` prints its own, so the same classes
/// in another order agree. Different classes are still overruled.
#[test]
fn a_correction_in_another_order_than_who_is_not_overruled() {
    let overruled = |set: [&str; 3]| {
        let start = at("Mon Aug 10 20:13:00 2026");
        let got = intervals_with(&serde_json::json!([
            { "startTs": start, "endTs": start, "classes": set, "setAt": start }
        ]));
        let named = got.iter().find(|i| i["startTs"] == start).expect("the row");
        assert_eq!(classes(named), "PAL/ROG/BER");
        named["userOverruled"] == true
    };
    assert!(!overruled(["BER", "PAL", "ROG"]));
    assert!(overruled(["BER", "PAL", "ENC"]));
}

#[test]
fn four_rows_make_four_eras_each_cut_at_the_row_that_states_it() {
    let got: Vec<(String, i64, Option<i64>, String)> = (intervals().iter())
        .map(|i| {
            (
                classes(i),
                i["startTs"].as_i64().unwrap(),
                i["endTs"].as_i64(),
                i["startReason"].as_str().unwrap().to_string(),
            )
        })
        .collect();
    assert_eq!(
        got,
        vec![
            (
                "PAL/MNK/ENC".into(),
                at("Thu Aug 06 22:27:16 2026"),
                Some(at("Mon Aug 10 20:13:00 2026")),
                "logStart".into()
            ),
            (
                "PAL/ROG/BER".into(),
                at("Mon Aug 10 20:13:00 2026"),
                Some(at("Tue Aug 11 21:01:24 2026")),
                "who".into()
            ),
            (
                "PAL/MNK/ENC".into(),
                at("Tue Aug 11 21:01:24 2026"),
                Some(at("Wed Aug 12 22:42:20 2026")),
                "who".into()
            ),
            (
                "PAL/RNG/SHM".into(),
                at("Wed Aug 12 22:42:20 2026"),
                None,
                "who".into()
            ),
        ]
    );
}

#[test]
fn the_six_day_ding_window_corroborates_the_reroll_row_instead_of_replacing_the_rows() {
    let all = intervals();
    // Every slot is stated by a row, none inferred.
    for i in &all {
        for slot in i["slots"].as_array().unwrap() {
            assert_eq!(slot["provenance"], "who", "{i}");
        }
    }
    // The row dates the re-roll; the downward ding is recorded beside it, not as a cut of its own.
    let reroll = all.last().unwrap();
    assert_eq!(
        reroll["startTs"].as_i64(),
        Some(at("Wed Aug 12 22:42:20 2026"))
    );
    assert_eq!(reroll["startAlso"], serde_json::json!(["levelDrop"]));
    // The Aug 09 morning (`[50 PAL/MNK/ENC]` at 10:41:31) stays what its row said.
    let morning = at("Sun Aug 09 10:41:31 2026");
    let covering = (all.iter())
        .find(|i| {
            i["startTs"].as_i64().unwrap() <= morning
                && i["endTs"].as_i64().is_none_or(|end| morning < end)
        })
        .expect("an interval covers the morning row");
    assert_eq!(classes(covering), "PAL/MNK/ENC");
}
