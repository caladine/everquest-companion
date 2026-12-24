//! Cannibalize hits YOU, and that is no fight (the 2026-12-22 scan of other apps, bug 3: another app
//! opened a fight against yourself). Real lines: `tests/fixtures/jos437-finishing-blow.log` 1363-1365.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::ingest::ingest_event;
use fold::combat::state::EngineState;
use fold::event::Event;

#[test]
fn cannibalize_opens_no_fight_and_books_no_damage() {
    let mut st = EngineState::new();
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        None,
    );
    let lines = [
        "[Thu Aug 20 02:36:31 2026] You begin casting Cannibalization I.",
        "[Thu Aug 20 02:36:32 2026] You hit yourself for 1924 points of unresistable damage by Cannibalization I.",
        "[Thu Aug 20 02:36:32 2026] Your body aches as your mind clears.",
    ];
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            ingest_event(&mut st, &Event::from_json(ev.finish()).unwrap());
        }
    }
    assert!(st.current.is_none(), "no fight against yourself");
    let booked: i64 = st
        .zone_agg
        .out
        .values()
        .flat_map(|source| source.by_skill.values())
        .map(|s| s.total)
        .sum();
    assert_eq!(booked, 0);
}
