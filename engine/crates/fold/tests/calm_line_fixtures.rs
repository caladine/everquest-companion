//! The calm line on real bytes (AGENTS.md, JOS-213): a calm spell is Beneficial, yet what it watches
//! is a mob's state, so its row belongs to the debuffs window (`calms_target`, routed by
//! `timer_row_surface`). The fixtures are the owner's: `w64-pacify-mob.log` (Wed Aug 05, Pacify on
//! fire giants in Nagafen's Lair) and `w65-pacify-mob-death.log` (Mon Jul 20, Soothe on a shin ghoul
//! knight and a vampire bat). The unit half is
//! `a_calm_line_is_the_one_buff_that_belongs_to_the_debuffs_window` (buff_timer_rows.rs).
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buff_timer_rows::{
    build_timer_rows, timer_row_surface, BuffTimerRow, TimerSurface,
};
use fold::modules::buff_timers::BuffTimersModule;
use fold::modules::buffs::{shared_core, BuffsModule};
use fold::spell_facts::SpellFacts;
use fold::EqModule;

/// The timer rows after folding `fixture` up to (not including) the first line containing `until`.
fn rows(fixture: &str, until: Option<&str>) -> Vec<BuffTimerRow> {
    let path = format!(
        "{}/../../../tests/fixtures/{fixture}",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(path).expect("fixture");
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let core = shared_core(facts.clone());
    let mut buffs = BuffsModule::new(facts, core.clone());
    let mut timers = BuffTimersModule::new(core);
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    for (seq, raw) in text.lines().enumerate() {
        if until.is_some_and(|u| raw.contains(u)) {
            break;
        }
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            let ev = Event::from_json(ev.finish()).unwrap();
            buffs.on_event(&ev, false);
            timers.on_event(&ev, false);
        }
    }
    build_timer_rows(&buffs.active_buffs(), &timers.holds(), timers.ends())
}

fn calm_rows<'a>(rows: &'a [BuffTimerRow], spell: &str) -> Vec<&'a BuffTimerRow> {
    rows.iter().filter(|r| r.name == spell).collect()
}

#[test]
fn a_landed_pacify_is_a_debuffs_row_on_the_mob_and_its_wear_off_ends_it() {
    // Two landings in, before the third cast (20:30:56).
    let mid = rows("w64-pacify-mob.log", Some("20:30:56 2026]"));
    let pacify = calm_rows(&mid, "Pacify");
    assert!(!pacify.is_empty(), "{mid:?}");
    for r in &pacify {
        assert!(r.calms_target, "{r:?}");
        assert_eq!(timer_row_surface(r), TimerSurface::Debuffs, "{r:?}");
        assert_eq!(r.target.as_deref(), Some("a fire giant warrior"), "{r:?}");
    }
    // By the end every Pacify has printed its wear-off (20:31:15 to 20:32:05): no row is left.
    let end = rows("w64-pacify-mob.log", None);
    assert!(calm_rows(&end, "Pacify").is_empty(), "{end:?}");
}

#[test]
fn soothe_rows_follow_their_own_mobs() {
    let end = rows("w65-pacify-mob-death.log", None);
    let soothe = calm_rows(&end, "Soothe");
    // The shin ghoul knight's Soothe wore off at 19:44:56; the vampire bat's is still up.
    let targets: Vec<_> = soothe.iter().map(|r| r.target.as_deref()).collect();
    assert_eq!(targets, vec![Some("a vampire bat")], "{end:?}");
    assert!(soothe[0].calms_target);
    assert_eq!(timer_row_surface(soothe[0]), TimerSurface::Debuffs);
}
