//! Your own slow is on the debuffs window (the 2026-12-22 scan of other apps, bug 21: another app
//! left a shaman's slows and DoTs off "on targets"). Real log: `tests/fixtures/w69-golem-slow-cycle.log`,
//! a shaman casting Togor's Insects (line 16) that lands as `a rock golem yawns.` (line 27), and
//! Venom of the Snake (line 822) landing as `A rock golem has been poisoned.` (line 826).
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buffs::{shared_core, BuffsModule};
use fold::modules::buffs_shapes::{spell_key, BuffClass};
use fold::spell_facts::SpellFacts;
use fold::EqModule;

const LOG: &str = include_str!("../../../../tests/fixtures/w69-golem-slow-cycle.log");

/// The debuff rows on a rock golem after folding the log's lines `from..=to` (1-based).
fn debuffs(from: usize, to: usize) -> Vec<String> {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let mut module = BuffsModule::new(facts.clone(), shared_core(facts));
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    for (seq, raw) in LOG.lines().enumerate().skip(from - 1).take(to + 1 - from) {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            module.on_event(&Event::from_json(ev.finish()).unwrap(), false);
        }
    }
    module
        .active_buffs()
        .into_iter()
        .filter(|r| r.cls == BuffClass::Debuff)
        .filter(|r| r.target.as_deref().map(str::to_lowercase).as_deref() == Some("a rock golem"))
        .filter(|r| r.overlay_duration_ms.is_some_and(|d| d > 0))
        .map(|r| spell_key(&r.spell))
        .collect()
}

#[test]
fn your_slow_on_a_mob_is_a_counting_debuff_row() {
    assert!(debuffs(16, 27).contains(&spell_key("Togor's Insects")));
}

#[test]
fn your_dot_on_a_mob_is_a_counting_debuff_row() {
    assert!(debuffs(822, 826).contains(&spell_key("Venom of the Snake")));
}
