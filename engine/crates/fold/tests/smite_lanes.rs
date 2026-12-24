//! The Smite skill lane and the spell named Smite share a name and never merge (AGENTS.md, JOS-81):
//! over the owner's own window (`tests/fixtures/w25-per-mob-miss-ghosts.log`, Sun Aug 02, a paladin
//! swinging Smite and casting the spell Smite in the same fights), the per-category drill keeps the
//! 14 swings and the 3 casts apart, and every category total is exact. A source's top-level lane
//! list is keyed by name alone, so there the two share one row: stated, not hidden (888 over 17).
//! The parser half and the Ranged lane are `eqlog/tests/combat_lanes.rs`.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::ingest::ingest_event;
use fold::combat::state::EngineState;
use fold::event::Event;

fn fold(fixture: &str, player: &str) -> EngineState {
    let path = format!(
        "{}/../../../tests/fixtures/{fixture}",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).expect("fixture");
    let mut st = EngineState::new();
    st.set_player_name(player);
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some(player.to_string()),
    );
    for (seq, raw) in text.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            ingest_event(&mut st, &Event::from_json(ev.finish()).expect("JSON"));
        }
    }
    st
}

#[test]
fn the_smite_swing_and_the_smite_spell_stay_apart_in_the_category_drill() {
    let st = fold("w25-per-mob-miss-ghosts.log", "Primitive");
    let you = st.zone_agg.out.get("you").expect("your row");
    let cat = |c: &str| {
        you.by_category
            .get(c)
            .unwrap_or_else(|| panic!("{c} category"))
    };
    let lane = |c: &str, name: &str| {
        let l = cat(c)
            .by_skill
            .get(name)
            .unwrap_or_else(|| panic!("{c}/{name}"));
        (l.total, l.hits)
    };
    assert_eq!(lane("melee", "Smite"), (433, 14));
    assert_eq!(lane("spell", "Smite"), (455, 3));
    // The paladin's proc is its own row and never a melee lane.
    assert_eq!(lane("spell", "Smiting Strike · proc"), (973, 14));
    assert!(cat("melee").by_skill.get("Smiting Strike · proc").is_none());

    // Every category total is the sum of its own lanes: nothing lost, nothing counted twice.
    for c in ["melee", "spell"] {
        let sum: i64 = cat(c).by_skill.values().map(|l| l.total).sum();
        assert_eq!(sum, cat(c).total, "{c}");
    }
    assert_eq!(cat("melee").total, 13_269);
    assert_eq!(cat("spell").total, 1_428);

    // The top-level list is keyed by name alone: the two Smites share its one row.
    let top = you.by_skill.get("Smite").expect("top-level Smite row");
    assert_eq!((top.total, top.hits), (888, 17));
}
