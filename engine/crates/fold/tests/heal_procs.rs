//! The healing meter tells cast heals from procs (owner, 2026-12-22, W4 of the competitor scan:
//! "make our apps have as many (reasonable) features"). Real logs, folded whole:
//!
//!   * `w2-xeneker-death.log` (Primitive, a shadow knight, Jul 20): Siphon Life, Healing and Lay on
//!     Hands each behind a `You begin casting` line; Vampiric Curse taps every 6 s for its 54 s from
//!     one cast; Vampiric Embrace is the self-buff whose only effect is a proc, so the 25 heals named
//!     after it are its proc firing.
//!   * `w51-round-flurry-era.log`: Blood Draw Strike, a poison's melee proc, with no cast line.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::healing::{build_healing_view, HealAccum, HealInput, HealSourceKind};
use fold::combat::ingest::ingest_event;
use fold::combat::procdetect::SpellOrigin;
use fold::combat::state::EngineState;
use fold::event::Event;
use serde_json::Value;

fn fold_zone(log: &str, player: &str) -> Value {
    let mut st = EngineState::new();
    st.set_player_name(player);
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some(player.to_string()),
    );
    for (seq, raw) in log.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            ingest_event(&mut st, &Event::from_json(ev.finish()).unwrap());
        }
    }
    serde_json::to_value(build_healing_view(&st.zone_agg.heal, 60.0)).unwrap()
}

/// (count, origin) of every lane of the self row named `spell`.
fn lanes(view: &Value, spell: &str) -> Vec<(i64, Option<String>)> {
    let you = view["healers"]
        .as_array()
        .unwrap()
        .iter()
        .find(|h| h["id"] == "you")
        .expect("your row");
    you["spells"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|l| l["name"] == spell)
        .map(|l| {
            (
                l["count"].as_i64().unwrap(),
                l["origin"].as_str().map(str::to_string),
            )
        })
        .collect()
}

#[test]
fn a_shadow_knights_casts_taps_and_proc_buff_heals_split_by_origin() {
    let v = fold_zone(
        include_str!("../../../../tests/fixtures/w2-xeneker-death.log"),
        "Primitive",
    );
    // Every cast line explains its heals: none of these has a proc lane.
    assert_eq!(lanes(&v, "Siphon Life"), vec![(28, None)]);
    assert_eq!(lanes(&v, "Healing"), vec![(9, None)]);
    assert_eq!(lanes(&v, "Lay on Hands VI"), vec![(3, None)]);
    // 73 tap ticks from 17 casts, all inside the spell's 54 s: casts, though only the first tick
    // of each cast falls in the 12 s cast window.
    assert_eq!(lanes(&v, "Vampiric Curse"), vec![(73, None)]);
    // The proc buff's heals are procs, every one.
    assert_eq!(
        lanes(&v, "Vampiric Embrace"),
        vec![(25, Some("proc".to_string()))]
    );

    let you = v["healers"]
        .as_array()
        .unwrap()
        .iter()
        .find(|h| h["id"] == "you")
        .unwrap();
    let w = &you["withoutProcs"];
    assert_eq!(
        you["count"].as_i64().unwrap() - w["count"].as_i64().unwrap(),
        25
    );
    let proc_total: i64 = you["spells"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|l| l["origin"] == "proc")
        .map(|l| l["total"].as_i64().unwrap())
        .sum();
    assert_eq!(
        you["total"].as_i64().unwrap() - w["total"].as_i64().unwrap(),
        proc_total
    );
}

#[test]
fn a_poisons_melee_proc_heal_is_a_proc() {
    let v = fold_zone(
        include_str!("../../../../tests/fixtures/w51-round-flurry-era.log"),
        "Primitive",
    );
    let blood = lanes(&v, "Blood Draw Strike");
    assert!(!blood.is_empty(), "{v}");
    assert!(
        blood.iter().all(|(_, o)| o.as_deref() == Some("proc")),
        "{blood:?}"
    );
}

fn heal(amount: i64, raw: Option<i64>, origin: SpellOrigin) -> HealInput<'static> {
    HealInput {
        amount,
        raw_amount: raw,
        spell: Some("Lifetap"),
        crit: false,
        origin,
    }
}

/// A proc rides a lane of its own beside the cast lane of the same spell, the row keeps every
/// line, and `withoutProcs` states the row as the meter shows it with procs off.
#[test]
fn a_proc_heal_rides_its_own_lane_and_leaves_the_row_without_procs() {
    let mut a = HealAccum::new();
    let you = HealSourceKind::You;
    a.add_friendly("you", "You", you, &heal(500, None, SpellOrigin::Cast));
    a.add_friendly("you", "You", you, &heal(60, Some(90), SpellOrigin::Proc));
    let v = build_healing_view(&a, 10.0);
    let row = &v.healers[0];
    assert_eq!((row.total, row.count, row.overheal), (560, 2, 30));
    let w = row.without_procs.as_ref().expect("the row has a proc");
    assert_eq!(
        (w.total, w.count, w.overheal, w.max, w.min),
        (500, 1, 0, 500, Some(500))
    );
    let origins: Vec<_> = row
        .spells
        .iter()
        .map(|l| (l.name.as_str(), l.origin))
        .collect();
    assert_eq!(origins, vec![("Lifetap", None), ("Lifetap", Some("proc"))]);
    // A row with no proc line carries no `withoutProcs` at all.
    let mut b = HealAccum::new();
    b.add_friendly("you", "You", you, &heal(500, None, SpellOrigin::Cast));
    assert!(build_healing_view(&b, 10.0).healers[0]
        .without_procs
        .is_none());
}
