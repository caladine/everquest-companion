//! A spell the game has and the wiki has no page for lands as a buff (fork issue #45, Frenzied
//! Burnout I from the Magician AA Companion's Fury). The row comes from `spellAdditionsList.ts`
//! through the sidecar; before it, the landing line was `unknown` and the buff could not be tracked.
//! The lines are `tests/fixtures/g1-group-lifecycle.log:42-43`.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::alerts::AlertsModule;
use fold::{Defines, EqModule};
use serde_json::json;

const LINES: [&str; 2] = [
    "[Wed Jul 29 01:21:21 2026] Rykkerr begins casting Frenzied Burnout I.",
    "[Wed Jul 29 01:21:21 2026] a bloodthirsty ghoul enters an accelerated frenzy.",
];

#[test]
fn the_added_row_is_in_the_catalog_with_its_duration() {
    let db = eqlog::spelldb::shared();
    let row = db
        .spells
        .iter()
        .find(|s| s.name == "Frenzied Burnout I")
        .expect("the addition is loaded");
    assert_eq!(row.duration_ms, Some(66_000));
    assert_eq!(row.target_type.as_deref(), Some("Pet"));
}

#[test]
fn frenzied_burnout_lands_as_a_buff_on_the_pet() {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Thornvale".to_string()),
    );
    let mut alerts = AlertsModule::new();
    alerts.define(&json!([{
        "id": "landed",
        "name": "It landed",
        "enabled": true,
        "cooldownMs": 0,
        "sound": { "packId": "p", "soundId": "s" },
        "trigger": {
            "type": "event",
            "kind": "buffApply",
            "where": { "spell": "Frenzied Burnout I" }
        }
    }]));
    for (seq, raw) in LINES.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            alerts.on_event(&Event::from_json(ev.finish()).unwrap(), true);
        }
    }
    let fired: Vec<String> = alerts.take_fires().into_iter().map(|f| f.message).collect();
    assert_eq!(fired.len(), 1, "{fired:?}");
    assert!(fired[0].contains("accelerated frenzy"), "{fired:?}");
}
