//! Selo's wear-off sentence is the slows' landing (the 2026-12-22 scan of other apps, bug 5: a
//! bard's "You slow down." read as a slow on you). The spell file gives both Selo's songs the
//! wear-off `You slow down.`, the landing on you of Languid Pace and the three Deeds. The parser
//! calls the sentence a landing; the buffs fold, holding Selo's on you, reads it as Selo's fade.
//!
//! Lines: `You begin singing <X>.` is the measured song shape (eqlog `parse/casts.rs`, the owner's
//! 2026-09-25 log); `Your feet move faster.` is real (tests/fixtures/p3-pet-upgraded-buff-bound.log
//! line 10). `You slow down.` is the spell file's own sentence: no log we hold prints it.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buffs::{shared_core, BuffsModule};
use fold::spell_facts::SpellFacts;
use fold::EqModule;

const SING: &str = "[Sun Jul 19 21:06:21 2026] You begin singing Selo's Accelerando.";
const LANDS: &str = "[Sun Jul 19 21:06:24 2026] Your feet move faster.";
const FADES: &str = "[Sun Jul 19 21:06:40 2026] You slow down.";

fn setup() -> BuffsModule {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let core = shared_core(facts.clone());
    BuffsModule::new(facts, core)
}

fn feed(module: &mut BuffsModule, lines: &[&str]) {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            module.on_event(&Event::from_json(ev.finish()).unwrap(), false);
        }
    }
}

fn selo(module: &BuffsModule) -> bool {
    module
        .active_buffs()
        .iter()
        .any(|b| b.spell.starts_with("Selo's"))
}

#[test]
fn selos_fade_clears_selos_and_lands_nothing() {
    let mut module = setup();
    feed(&mut module, &[SING, LANDS]);
    assert!(selo(&module), "{:?}", module.active_buffs());
    feed(&mut module, &[FADES]);
    assert!(
        module.active_buffs().is_empty(),
        "{:?}",
        module.active_buffs()
    );
}

#[test]
fn with_no_selos_on_you_the_sentence_is_still_the_slows_landing() {
    let mut module = setup();
    feed(&mut module, &[FADES]);
    // A slow on you is an incoming debuff: the bar shows none, as before.
    assert!(module.active_buffs().is_empty());
}
