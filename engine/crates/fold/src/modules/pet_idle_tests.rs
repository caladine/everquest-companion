//! Real log lines, each copied from a fixture (`tests/fixtures/p2-pet-arc-bound.log` Jaber and
//! Gonekn, `p1-unbound-pet.log` Kober and the feign lines), folded through the real parser.

use super::{PetIdleModule, ENGAGE_GAP_MS};
use crate::event::Event;
use crate::EqModule;
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use serde_json::Value;

struct Feed {
    parser: Parser,
    m: PetIdleModule,
    seq: i64,
}

impl Feed {
    fn new() -> Self {
        Feed {
            parser: Parser::new(
                Clock::new(Tz::get("America/Los_Angeles").unwrap()),
                None,
                Some("Primitive".to_string()),
            ),
            m: PetIdleModule::new(),
            seq: 0,
        }
    }

    fn lines(&mut self, text: &str) -> &mut Self {
        for raw in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
            self.seq += 1;
            let mut ev = Ev::new();
            if self.parser.parse_event(raw, self.seq, &mut ev) {
                let ev = Event::from_json(ev.finish()).expect("a JSON object");
                self.m.on_event(&ev, false);
            }
        }
        self
    }

    fn state(&self) -> Value {
        self.m.snapshot()["state"].clone()
    }
}

/// The p2 fixture's 12:43 fight, Jaber bound by its attack tell.
const JABER_FIGHT: &str = "
[Thu Aug 06 12:43:12 2026] Jaber told you, 'Attacking a greater kobold Master.'
[Thu Aug 06 12:43:13 2026] A greater kobold hits YOU for 20 points of damage.
[Thu Aug 06 12:43:13 2026] A greater kobold tries to cleave YOU, but misses!
[Thu Aug 06 12:43:17 2026] Jaber hit a greater kobold for 168 points of magic damage by Wrath.
[Thu Aug 06 12:43:17 2026] Jaber tries to slash a greater kobold, but misses!
[Thu Aug 06 12:43:19 2026] A greater kobold hits Jaber for 4 points of damage. (Riposte)
[Thu Aug 06 12:43:19 2026] Jaber slashes a greater kobold for 52 points of damage.
[Thu Aug 06 12:43:20 2026] You bash a greater kobold for 68 points of damage.
[Thu Aug 06 12:43:22 2026] A greater kobold hits YOU for 10 points of damage.
[Thu Aug 06 12:43:24 2026] Jaber slashes a greater kobold for 52 points of damage.
[Thu Aug 06 12:43:24 2026] You strike a greater kobold for 6 points of damage.
";

fn at(feed: &Feed, key: &str) -> i64 {
    feed.state()[key]
        .as_i64()
        .unwrap_or_else(|| panic!("{key} in {}", feed.state()))
}

#[test]
fn a_bound_pet_swinging_in_your_fight_keeps_its_last_swing_and_the_fight() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    let s = f.state();
    assert_eq!(s["pet"], "Jaber");
    assert!(s.get("hold").is_none(), "{s}");
    // The fight began at the first blow on you, and the last one was yours.
    assert_eq!(at(&f, "engagedTs") - at(&f, "fightTs"), 11_000);
    assert_eq!(
        at(&f, "swingTs"),
        at(&f, "engagedTs"),
        "the pet's last slash and your strike share 12:43:24"
    );
}

#[test]
fn a_pet_the_log_never_bound_is_never_watched() {
    // p2's first fight: Jaber swings beside you, but nothing has named it yours yet.
    let mut f = Feed::new();
    f.lines(
        "
[Thu Aug 06 12:35:41 2026] A greater kobold hits YOU for 10 points of damage.
[Thu Aug 06 12:35:48 2026] You bash a greater kobold for 124 points of damage.
[Thu Aug 06 12:35:50 2026] Jaber slashes a greater kobold for 21 points of damage.
[Thu Aug 06 12:35:50 2026] Jaber tries to cleave a greater kobold, but misses!
",
    );
    assert_eq!(f.state(), Value::Null);
}

#[test]
fn a_spell_is_no_swing_and_a_blow_on_the_pet_is_no_fight_of_yours() {
    let mut f = Feed::new();
    f.lines(
        "
[Thu Aug 06 12:43:12 2026] Jaber told you, 'Attacking a greater kobold Master.'
[Thu Aug 06 12:43:17 2026] Jaber hit a greater kobold for 168 points of magic damage by Wrath.
[Thu Aug 06 12:43:19 2026] A greater kobold hits Jaber for 4 points of damage. (Riposte)
",
    );
    let s = f.state();
    assert!(s.get("swingTs").is_none(), "{s}");
    assert!(s.get("fightTs").is_none(), "{s}");
}

#[test]
fn back_off_holds_for_the_fight_and_the_next_fight_clears_it() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    f.lines("[Thu Aug 06 12:43:25 2026] Jaber says, 'Sorry, Master... calming down.'");
    assert_eq!(f.state()["hold"], "backed");
    // Still the same fight (inside the gap): held.
    f.lines("[Thu Aug 06 12:43:30 2026] A greater kobold hits YOU for 10 points of damage.");
    assert_eq!(f.state()["hold"], "backed");
    // A blow more than the gap later is a new fight.
    let later = format!(
        "[Thu Aug 06 12:43:{:02} 2026] A greater kobold hits YOU for 10 points of damage.",
        30 + ENGAGE_GAP_MS / 1000 + 1
    );
    f.lines(&later);
    assert!(f.state().get("hold").is_none(), "{}", f.state());
}

#[test]
fn regroup_and_an_illegal_target_hold_like_a_back_off() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    f.lines("[Thu Aug 06 12:43:39 2026] Jaber says, 'Now regrouping, master.'");
    assert_eq!(f.state()["hold"], "backed");
    f.lines("[Thu Aug 06 12:43:40 2026] Jaber slashes a greater kobold for 52 points of damage.");
    assert!(f.state().get("hold").is_none(), "a swing ends it");
    f.lines("[Thu Aug 06 12:43:41 2026] Jaber says, 'I beg forgiveness, Master.  That is not a legal target.'");
    assert_eq!(f.state()["hold"], "backed");
}

#[test]
fn hold_lasts_past_the_fight_until_an_attack_order() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    f.lines("[Thu Aug 06 12:43:25 2026] Jaber says, 'Now holding, Master.  I will not start new attacks until ordered.'");
    f.lines("[Thu Aug 06 12:45:00 2026] A greater kobold hits YOU for 10 points of damage.");
    assert_eq!(
        f.state()["hold"],
        "holding",
        "a new fight does not lift a hold"
    );
    f.lines("[Thu Aug 06 12:45:01 2026] Jaber says, 'My leader is Primitive.'");
    assert_eq!(
        f.state()["hold"],
        "holding",
        "asking its leader is no order"
    );
    f.lines("[Thu Aug 06 12:45:02 2026] Jaber told you, 'Attacking a greater kobold Master.'");
    assert!(f.state().get("hold").is_none(), "{}", f.state());
}

#[test]
fn a_dead_pet_is_held_until_it_shows_again() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    f.lines("[Thu Aug 06 12:43:30 2026] Jaber has been slain by a greater kobold!");
    assert_eq!(f.state()["hold"], "dead");
    f.lines("[Thu Aug 06 12:43:40 2026] A greater kobold hits YOU for 10 points of damage.");
    assert_eq!(f.state()["hold"], "dead", "a new fight does not raise it");
    // A new pet bound by its own tell is the pet now.
    f.lines("[Thu Aug 06 12:44:51 2026] Gonekn told you, 'Attacking a greater kobold Master.'");
    assert_eq!(f.state()["pet"], "Gonekn");
    assert!(f.state().get("hold").is_none(), "{}", f.state());
}

#[test]
fn a_feign_holds_until_it_ends() {
    let mut f = Feed::new();
    f.lines("[Thu Jul 30 16:10:10 2026] Kober told you, 'Attacking Guard Effel Master.'");
    f.lines("[Thu Jul 30 16:10:15 2026] Kober slashes Guard Effel for 36 points of damage.");
    f.lines("[Thu Jul 30 16:10:16 2026] Guard Effel hits YOU for 20 points of damage.");
    f.lines("[Thu Jul 30 16:11:02 2026] You have become better at Feign Death! (34)");
    assert_eq!(f.state()["hold"], "feign");
    // The failure line is no end to the hold: errs toward silence.
    f.lines("[Thu Jul 30 16:11:11 2026] Primitive has fallen to the ground.");
    assert_eq!(f.state()["hold"], "feign");
    f.lines(
        "[Thu Jul 30 16:11:12 2026] You are no longer feigning death, because a spell hit you.",
    );
    assert!(f.state().get("hold").is_none(), "{}", f.state());
}

#[test]
fn your_death_forgets_the_pet() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    f.lines("[Thu Aug 06 12:43:30 2026] You have been slain by a greater kobold!");
    assert_eq!(f.state(), Value::Null);
}

#[test]
fn a_zone_line_ends_the_fight_and_keeps_a_summoned_pet() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    f.lines("[Thu Aug 06 12:45:00 2026] You have entered Nagafen's Lair.");
    let s = f.state();
    assert_eq!(s["pet"], "Jaber");
    assert!(s.get("fightTs").is_none(), "{s}");
}

#[test]
fn quiet_lines_publish_nothing_new() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    let cursor = f.m.published_seq();
    f.lines("[Thu Aug 06 12:43:24 2026] Your faction standing with Kobolds of Fire Pit has been adjusted by -3.");
    assert_eq!(f.m.published_seq(), cursor);
}

#[test]
fn the_whole_p2_fixture_ends_with_gonekn_backed_off_while_you_fight_on() {
    // 12:45:46 Gonekn backs off, and you fight the shaman alone for 13 s: a pet told to stand
    // still, never a warning.
    let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures/p2-pet-arc-bound.log");
    let text = std::fs::read_to_string(path).expect("the fixture log");
    let mut f = Feed::new();
    f.lines(&text);
    let s = f.state();
    assert_eq!(s["pet"], "Gonekn");
    assert_eq!(s["hold"], "backed");
    assert!(
        at(&f, "engagedTs") > at(&f, "swingTs"),
        "you fought on after its last swing: {s}"
    );
}

/// Two live pets named Jaber, yours and a group mate's (owner 2026-12-22, Q23; `combat/pettwin.rs`).
/// The log cannot tell their swings apart, so the alert errs towards silence: the leader line
/// changes nothing, the name's swings keep your pet's clock, and the twin's death holds the alert
/// until the name swings again, never warns about a pet that may be alive.
#[test]
fn a_same_named_group_mates_pet_never_raises_the_alert() {
    let mut f = Feed::new();
    f.lines(JABER_FIGHT);
    let before = f.state();
    f.lines("[Thu Aug 06 12:43:25 2026] Jaber says, 'My leader is Malkil.'");
    assert_eq!(
        f.state(),
        before,
        "the twin's leader line is not your pet's"
    );
    f.lines("[Thu Aug 06 12:43:30 2026] Jaber has been slain by a greater kobold!");
    assert_eq!(f.state()["hold"], "dead");
    f.lines("[Thu Aug 06 12:43:33 2026] Jaber slashes a greater kobold for 52 points of damage.");
    assert_eq!(f.state()["pet"], "Jaber");
    assert!(f.state().get("hold").is_none(), "{}", f.state());
}
