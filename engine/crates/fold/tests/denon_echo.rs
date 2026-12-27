//! Denon's Desperate Echo (fork issue #17): twelve seconds on each mob your Dirge hits, during which
//! the Dirge cannot hit that mob again. The log never names it. The damage and landing lines are a
//! bard's own log, as the player sent them; the clock on them is this test's.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buff_timer_rows::{
    build_timer_rows, timer_row_surface, TimerMode, TimerSurface,
};
use fold::modules::buffs::{shared_core, BuffsModule};
use fold::modules::buffs_shapes::BuffClass;
use fold::modules::buffs_view::ActiveBuff;
use fold::spell_facts::SpellFacts;
use fold::{Defines, EqModule};
use serde_json::json;

const ECHO: &str = "Denon's Desperate Echo";
const HIT: &str =
    "You hit froglok jin shaman for 2555 points of magic damage by Denon's Desperate Dirge VIII.";
const STAGGER: &str = "Froglok jin shaman staggers back a step.";

struct World {
    parser: Parser,
    module: BuffsModule,
    seq: i64,
    /// The log's clock at `:00`, off the first line folded.
    zero: i64,
}

impl World {
    fn new() -> Self {
        let facts = SpellFacts::project(&eqlog::spelldb::shared());
        World {
            parser: Parser::new(
                Clock::new(Tz::get("America/Los_Angeles").unwrap()),
                Some(eqlog::spelldb::shared()),
                Some("Thornvale".to_string()),
            ),
            module: BuffsModule::new(facts.clone(), shared_core(facts)),
            seq: 0,
            zero: 0,
        }
    }

    /// One log line, `sec` seconds in.
    fn at(&mut self, sec: i64, text: &str) -> &mut Self {
        let raw = format!("[Sat Dec 26 20:15:{sec:02} 2026] {text}");
        let mut ev = Ev::new();
        assert!(self.parser.parse_event(&raw, self.seq, &mut ev), "{raw}");
        self.seq += 1;
        let ev = Event::from_json(ev.finish()).unwrap();
        self.zero = ev.ts() - sec * 1000;
        self.module.on_event(&ev, true);
        self
    }

    /// The Echo rows on screen `sec` seconds in, with the log idle since its last line.
    fn echoes(&mut self, sec: i64) -> Vec<ActiveBuff> {
        self.module.on_tick(self.zero + sec * 1000, &[]);
        let mut rows = self.module.active_buffs();
        rows.retain(|r| r.spell == ECHO);
        rows
    }

    /// Seconds left on the one Echo row, and how many mobs it stands for.
    fn left(&mut self, sec: i64) -> Option<(i64, i64)> {
        let rows = self.echoes(sec);
        assert!(rows.len() < 2, "{rows:?}");
        let row = rows.first()?;
        let ends = row.started_ts + row.overlay_duration_ms.unwrap();
        Some(((ends - self.zero) / 1000 - sec, row.count.unwrap_or(1)))
    }
}

#[test]
fn your_dirge_puts_a_twelve_second_debuff_on_the_mob_it_hit() {
    let mut w = World::new();
    w.at(1, HIT).at(1, STAGGER);
    let rows = w.echoes(1);
    let [row] = rows.as_slice() else {
        panic!("{rows:?}");
    };
    assert_eq!(row.cls, BuffClass::Debuff);
    assert_eq!(row.target.as_deref(), Some("froglok jin shaman"));
    assert_eq!(row.overlay_duration_ms, Some(12_000));
    assert_eq!((row.caster.as_deref(), row.count), (None, None));
    let bars = build_timer_rows(&rows, &[], &[]);
    assert_eq!(bars.len(), 1);
    assert_eq!(bars[0].mode, TimerMode::Countdown);
    assert_eq!(timer_row_surface(&bars[0]), TimerSurface::Debuffs);

    assert_eq!(w.left(12), Some((1, 1)));
    assert_eq!(w.left(13), None, "gone at its end, not held at 0s");
}

/// The Buffs tab's search and its box read the stats: the Echo is a line there once a Dirge has hit.
#[test]
fn the_echo_is_a_debuff_line_the_buffs_tab_can_search() {
    let mut w = World::new();
    w.at(1, HIT).at(1, STAGGER);
    let stats = w.module.snapshot()["state"]["stats"].clone();
    let line = &stats["denons desperate echo"];
    assert_eq!(line["spell"], ECHO, "{stats}");
    assert_eq!(line["cls"], "debuff");
    assert_eq!(line["estimateMs"], 12_000);
    assert_eq!(w.left(30), None);
    let stats = w.module.snapshot()["state"]["stats"].clone();
    assert_eq!(stats["denons desperate echo"]["spell"], ECHO, "kept after");
}

#[test]
fn each_mob_counts_down_on_its_own() {
    let mut w = World::new();
    w.at(1, HIT).at(
        1,
        "You hit Trakanon for 900 points of magic damage by Denon's Desperate Dirge.",
    );
    let targets: Vec<_> = w.echoes(1).into_iter().filter_map(|r| r.target).collect();
    assert_eq!(targets, ["froglok jin shaman", "Trakanon"]);
}

/// A second Dirge cannot hit a mob that still has the Echo, so its lines are other mobs of the name.
#[test]
fn several_mobs_of_one_name_are_one_row_counting_to_the_first_that_is_free() {
    let mut w = World::new();
    w.at(1, HIT).at(1, STAGGER).at(1, HIT).at(1, STAGGER);
    assert_eq!(w.left(1), Some((12, 2)));
    w.at(7, HIT).at(7, HIT).at(7, HIT);
    assert_eq!(w.left(7), Some((6, 5)), "the first two are free first");
    assert_eq!(w.left(13), Some((6, 3)), "then the other three");
    assert_eq!(w.left(19), None);
}

/// A name of its own is one mob: a hit on it before 0s means its Echo was already gone.
#[test]
fn a_named_mob_hit_again_starts_over() {
    let hit = "You hit Trakanon for 900 points of magic damage by Denon's Desperate Dirge II.";
    let mut w = World::new();
    w.at(1, hit).at(12, hit);
    assert_eq!(w.left(12), Some((12, 1)));
}

#[test]
fn a_resisted_dirge_leaves_no_echo() {
    let mut w = World::new();
    w.at(1, "You begin singing Denon's Desperate Dirge VIII.")
        .at(
            4,
            "froglok jin shaman resisted your Denon's Desperate Dirge VIII!",
        );
    assert!(w.echoes(4).is_empty());
}

#[test]
fn a_death_ends_one_echo_of_that_name() {
    let mut w = World::new();
    w.at(1, HIT).at(1, HIT);
    w.at(3, "You have slain froglok jin shaman!");
    assert_eq!(w.left(3), Some((10, 1)));
    w.at(4, "You have slain froglok jin shaman!");
    assert_eq!(w.left(4), None);
}

#[test]
fn zoning_clears_it() {
    let mut w = World::new();
    w.at(1, HIT).at(4, "You have entered Old Sebilis.");
    assert!(w.echoes(4).is_empty());
}

/// As every debuff: another player's draws only for a caster on the externals list, and says whose.
#[test]
fn another_bards_dirge_counts_only_when_you_listed_them() {
    let theirs =
        "Dranix hit froglok jin shaman for 700 points of magic damage by Denon's Desperate Dirge V.";
    let mut w = World::new();
    w.at(1, theirs);
    assert!(w.echoes(1).is_empty());
    w.module.define(&json!({ "externals": ["Dranix"] }));
    w.at(2, theirs);
    let rows = w.echoes(2);
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].caster.as_deref(), Some("dranix"));
}

#[test]
fn a_mobs_dirge_on_you_or_another_player_is_nothing_of_yours() {
    let mut w = World::new();
    w.at(
        1,
        "skeletal guardian hit you for 315 points of magic damage by Denon's Desperate Dirge.",
    )
    .at(
        1,
        "skeletal guardian hit Dranix for 315 points of magic damage by Denon's Desperate Dirge.",
    );
    assert!(w.echoes(1).is_empty());
}

#[test]
fn another_song_of_denons_leaves_no_echo() {
    let mut w = World::new();
    w.at(1, "You hit froglok jin shaman for 40 points of magic damage by Denon's Disruptive Discord III.");
    assert!(w.echoes(1).is_empty());
}
