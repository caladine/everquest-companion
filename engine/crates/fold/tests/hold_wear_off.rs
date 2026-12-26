//! The wear-off line of a root or a snare ends its timer row (2026-12-26).
//!
//! Two spells, one gap between two modules. Ensnaring Roots lands as an ordinary buff line, so
//! `buffs` holds it, and wears off as a `cc` line, which only `buffTimers` read: the row was hidden for
//! a minute and came back on a mob long free. Snare lands as a `cc` line, so `buffTimers` holds it, and
//! wears off as an ordinary fade, which only `buffs` read: the row ran on to its full length and the
//! length was never learned.

use eqlog::{Clock, Parser, Tz};
use fold::modules::buff_timer_rows::{build_timer_rows, BuffTimerRow};
use fold::spell_facts::SpellFacts;
use fold::{registered, ClusterDeps, Fold};
use serde_json::Value;

fn fold(lines: &[&str]) -> Fold {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    let deps = ClusterDeps {
        facts: SpellFacts::project(&eqlog::spelldb::shared()),
        ..ClusterDeps::default()
    };
    let mut f = Fold::new(registered(deps), i64::MAX);
    let mut text = lines.join("\n");
    text.push('\n');
    f.fold_bytes(&parser, text.as_bytes());
    f
}

fn rows(f: &Fold) -> Vec<BuffTimerRow> {
    let buffs = f.registry.buffs().expect("buffs");
    let timers = f.registry.buff_timers().expect("buffTimers");
    build_timer_rows(&buffs.active_buffs(), &timers.holds(), timers.ends())
}

fn samples(f: &Fold, spell: &str) -> Value {
    let snaps = f.registry.snapshots();
    let modules = snaps["modules"].as_array().expect("modules");
    let buffs = modules.iter().find(|m| m["id"] == "buffs").expect("buffs");
    buffs["snapshot"]["state"]["stats"][spell]["n"].clone()
}

const CAST_ROOT: &str = "[Sat Dec 12 23:41:50 2026] You begin casting Ensnaring Roots.";
const ROOTED: &str = "[Sat Dec 12 23:41:53 2026] a gnoll pup is entwined by roots.";
const ROOT_OFF: &str =
    "[Sat Dec 12 23:41:58 2026] Your Ensnaring Roots spell has worn off of a gnoll pup.";
/// 62 s after the wear-off, past the minute the end is remembered.
const LATER: &str = "[Sat Dec 12 23:43:00 2026] You have entered combat.";

#[test]
fn a_broken_root_does_not_come_back() {
    assert_eq!(rows(&fold(&[CAST_ROOT, ROOTED])).len(), 1);
    assert!(rows(&fold(&[CAST_ROOT, ROOTED, ROOT_OFF])).is_empty());
    let f = fold(&[CAST_ROOT, ROOTED, ROOT_OFF, LATER]);
    assert!(rows(&f).is_empty(), "{:?}", rows(&f));
    // The Buffs tab lists the instance itself, which nothing hides.
    let buffs = f.registry.buffs().expect("buffs");
    assert!(buffs.active_buffs().is_empty());
    assert_ne!(samples(&f, "ensnaring roots"), 1, "a break is no length");
}

/// Two mobs of one name rooted, one breaks: the row stays for the other.
#[test]
fn one_of_two_roots_breaking_leaves_the_other() {
    let f = fold(&[CAST_ROOT, ROOTED, ROOTED, ROOT_OFF]);
    let left = rows(&f);
    assert_eq!(left.len(), 1, "{left:?}");
    assert_eq!(left[0].count.unwrap_or(1), 1);
}

const CAST_SNARE: &str = "[Sat Dec 12 18:01:00 2026] You begin casting Snare.";
const SNARED: &str = "[Sat Dec 12 18:01:02 2026] a gnoll pup has been ensnared.";
const SNARE_OFF: &str = "[Sat Dec 12 18:02:02 2026] Your Snare spell has worn off of a gnoll pup.";

#[test]
fn snare_ends_at_its_wear_off_and_its_length_is_learned() {
    assert_eq!(rows(&fold(&[CAST_SNARE, SNARED])).len(), 1);
    let f = fold(&[CAST_SNARE, SNARED, SNARE_OFF]);
    assert!(rows(&f).is_empty(), "{:?}", rows(&f));
    assert_eq!(samples(&f, "snare"), 1);
}

/// A fade of another spell, or on another mob, leaves the hold.
#[test]
fn another_fade_leaves_the_snare() {
    for other in [
        "[Sat Dec 12 18:02:02 2026] Your Snare spell has worn off of a gnoll.",
        "[Sat Dec 12 18:02:02 2026] Your Tashania spell has worn off of a gnoll pup.",
    ] {
        let f = fold(&[CAST_SNARE, SNARED, other]);
        assert_eq!(rows(&f).len(), 1, "{other}");
        let timers = f.registry.buff_timers().expect("buffTimers");
        assert!(timers.ends().is_empty(), "{other}");
    }
}
