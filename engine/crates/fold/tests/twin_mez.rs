//! Breaking the mez on one of two same-named mobs leaves the other's (the 2026-12-22 scan of other
//! apps, bug 8: another app cleared every chip of that name). Real lines:
//! `tests/fixtures/w31-item-merge-sources.log` 32-41 (a Mesmerization cycle on a froglok ton
//! knight); the second landing is the same line in the same second, on its twin (an area mez).
//!
//! The limit, stated in `buff_rounds.rs`: two landings on one name in DIFFERENT seconds are read as
//! a re-mez of the same mob (the log names no instance), so there the row holds one, and its wear-off
//! ends it.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buff_timers::BuffTimersModule;
use fold::modules::buffs::{shared_core, BuffsModule};
use fold::spell_facts::SpellFacts;
use fold::EqModule;

#[test]
fn one_twin_waking_leaves_the_other_held() {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let core = shared_core(facts.clone());
    let mut buffs = BuffsModule::new(facts, core.clone());
    let mut timers = BuffTimersModule::new(core);
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    let feed = |buffs: &mut BuffsModule, timers: &mut BuffTimersModule, lines: &[&str]| {
        for (seq, raw) in lines.iter().enumerate() {
            let mut ev = Ev::new();
            if parser.parse_event(raw, seq as i64, &mut ev) {
                let ev = Event::from_json(ev.finish()).unwrap();
                buffs.on_event(&ev, false);
                timers.on_event(&ev, false);
            }
        }
    };
    feed(
        &mut buffs,
        &mut timers,
        &[
            "[Tue Jul 28 23:41:54 2026] You begin casting Mesmerization.",
            "[Tue Jul 28 23:41:55 2026] a froglok ton knight has been mesmerized.",
            "[Tue Jul 28 23:41:55 2026] a froglok ton knight has been mesmerized.",
        ],
    );
    let held = |t: &BuffTimersModule| t.holds().iter().map(|h| h.count.unwrap_or(1)).sum::<i64>();
    assert_eq!(held(&timers), 2, "{:?}", timers.holds());
    feed(&mut buffs, &mut timers, &[
        "[Tue Jul 28 23:41:58 2026] Your Mesmerization spell has worn off of a froglok ton knight.",
        "[Tue Jul 28 23:41:58 2026] A froglok ton knight has been awakened by Primitive.",
    ]);
    assert_eq!(held(&timers), 1, "{:?}", timers.holds());
}
