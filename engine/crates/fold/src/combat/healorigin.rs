//! Where a heal line came from: a cast, a proc, or a held clicky (owner, 2026-12-22, W4 of the
//! competitor scan: "make our apps have as many (reasonable) features"; the idea seen in SEQO).
//!
//! The healing meter counts cast heals by default and keeps procs (a weapon's lifetap strike, a
//! proc buff's heal, a poison's tap) behind its "+ Procs" chip, so one heal line has to be judged
//! once. Two sources decide it, and the log is read first:
//!
//!   1. The log. Only the player prints `You begin casting <Spell>.`, so a heal of yours that a cast
//!      line explains (`RecentCasts`, the same 12 s join the procs list uses) is a cast. A heal over
//!      time (`… over time for N …`) and a Quick Buff burst landing are casts too: the first ticks a
//!      minute past its cast, the second re-applies memorized buffs and prints only the landings.
//!   2. The spell DB (`spellfacts`, the committed copy of the client's spell table). A line whose
//!      only effect grants a proc heals nothing itself, so a heal named after it is the proc firing
//!      even when you just cast the buff. A line that heals or taps PER TICK keeps landing after its
//!      cast for the line's duration, so a tick inside that span of a cast that took is a cast,
//!      though it prints no `over time` (Vampiric Curse, Ethereal Cleansing).
//!
//! What is left of yours, a heal no cast of yours explains, is a proc, or a click when you hold an
//! instant clicky for it (`castless_kind_key`).
//!
//! Somebody else's heal has no cast line in your log to read, so only the DB speaks for it: a proc
//! grant or a line no class can cast is a proc, everything else counts as a cast. A spell the DB
//! does not know stays a cast there: not knowing is not evidence.
//!
//! The DB is the committed `spells.json` the fold already reads, not the player's `spells_us.txt`:
//! the fold is a pure function of the log and committed files (a replay and a live read must agree),
//! and the client file is read off the ingest thread only (`engined::spells`).

use std::collections::HashSet;

use crate::combat::procdetect::{
    castless_kind_key, CastVerdict, RecentCasts, SpellOrigin, QUICK_BUFF_BURST_MS,
};
use crate::combat::spellfacts::{
    arm_window_ms_key, duration_ms_key, is_proc_grant_key, is_tick_heal_key, is_unplayable_key,
};
use eqlog::names::spell_canon_key;

/// How long past a ticking line's listed duration a tick may still land: one 6 s tick, plus the
/// whole-second stamp slack the cast window already allows.
const TICK_SLACK_MS: i64 = 7_500;

/// One heal line, as the judgement reads it.
pub struct HealJudge<'a> {
    pub spell: &'a str,
    pub ts: i64,
    /// The healer is you.
    pub mine: bool,
    /// The line said `over time`.
    pub over_time: bool,
    /// ts of the last `You activate Quick Buff.`, or 0 when none has been seen.
    pub quick_buff_ts: i64,
}

/// Where one heal line came from. Consuming for your own heals, as `RecentCasts::origin` is: ask
/// once per line, in log order.
pub fn heal_origin(
    recent: &mut RecentCasts,
    held: &HashSet<String>,
    h: &HealJudge<'_>,
) -> SpellOrigin {
    let key = spell_canon_key(h.spell);
    if !h.mine {
        return if is_proc_grant_key(&key) || is_unplayable_key(&key) {
            SpellOrigin::Proc
        } else {
            SpellOrigin::Cast
        };
    }
    if h.over_time || in_quick_buff_burst(h) {
        return SpellOrigin::Cast;
    }
    if is_proc_grant_key(&key) {
        return castless_kind_key(CastVerdict::Proc, &key, held);
    }
    if recent.origin_key(&key, h.ts) == CastVerdict::Cast || ticking(recent, &key, h.ts) {
        return SpellOrigin::Cast;
    }
    castless_kind_key(CastVerdict::Proc, &key, held)
}

fn in_quick_buff_burst(h: &HealJudge<'_>) -> bool {
    h.quick_buff_ts > 0 && (0..=QUICK_BUFF_BURST_MS).contains(&(h.ts - h.quick_buff_ts))
}

/// A tick of a line that heals per tick, inside its duration from the firing a cast of yours
/// explained.
fn ticking(recent: &RecentCasts, key: &str, ts: i64) -> bool {
    if !is_tick_heal_key(key) {
        return false;
    }
    let (Some(landed), Some(duration)) = (recent.last_landed(key), duration_ms_key(key)) else {
        return false;
    };
    let span = duration + arm_window_ms_key(key) + TICK_SLACK_MS;
    (0..=span).contains(&(ts - landed))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mine(spell: &str, ts: i64) -> HealJudge<'_> {
        HealJudge {
            spell,
            ts,
            mine: true,
            over_time: false,
            quick_buff_ts: 0,
        }
    }

    fn cast(r: &mut RecentCasts, spell: &str, ts: i64) {
        r.note_key(spell_canon_key(spell), ts);
    }

    /// A heal your own cast line explains is a cast; the same heal with no cast line is a proc.
    #[test]
    fn the_cast_line_decides_your_own_heal() {
        let held = HashSet::new();
        let mut r = RecentCasts::new();
        cast(&mut r, "Superior Healing", 1_000);
        assert_eq!(
            heal_origin(&mut r, &held, &mine("Superior Healing", 4_000)),
            SpellOrigin::Cast
        );
        assert_eq!(
            heal_origin(&mut r, &held, &mine("Lifetap Strike", 9_000)),
            SpellOrigin::Proc
        );
    }

    /// The two old refusals hold: a heal over time and a Quick Buff burst landing are casts.
    #[test]
    fn heal_over_time_and_quick_buff_landings_are_casts() {
        let held = HashSet::new();
        let mut r = RecentCasts::new();
        let tick = HealJudge {
            over_time: true,
            ..mine("Slugs Healing", 1_000)
        };
        assert_eq!(heal_origin(&mut r, &held, &tick), SpellOrigin::Cast);
        let burst = HealJudge {
            quick_buff_ts: 1_000,
            ..mine("Valor", 4_000)
        };
        assert_eq!(heal_origin(&mut r, &held, &burst), SpellOrigin::Cast);
    }

    /// Vampiric Embrace only grants a proc, so its heal is the proc even right after the cast.
    #[test]
    fn a_proc_grant_heal_is_a_proc_even_after_its_cast() {
        let held = HashSet::new();
        let mut r = RecentCasts::new();
        cast(&mut r, "Vampiric Embrace", 1_000);
        assert_eq!(
            heal_origin(&mut r, &held, &mine("Vampiric Embrace", 5_000)),
            SpellOrigin::Proc
        );
    }

    /// Vampiric Curse taps per tick for 54 s: every tick of a cast that took is a cast, a tick long
    /// after it is not.
    #[test]
    fn a_tap_ticks_as_a_cast_for_its_duration() {
        let held = HashSet::new();
        let mut r = RecentCasts::new();
        cast(&mut r, "Vampiric Curse", 0);
        for ts in [5_000, 11_000, 17_000, 23_000, 59_000] {
            assert_eq!(
                heal_origin(&mut r, &held, &mine("Vampiric Curse", ts)),
                SpellOrigin::Cast,
                "{ts}"
            );
        }
        assert_eq!(
            heal_origin(&mut r, &held, &mine("Vampiric Curse", 200_000)),
            SpellOrigin::Proc
        );
    }

    /// Slug's Healing writes its tick `Increase Current Hit Points by 200 per Tick` (a space in
    /// `Hit Points`), which the tick rule once missed. The cast and seven ticks of
    /// `tests/fixtures/w69-golem-slow-cycle.log` (cast 21:03:55, ticks 21:03:59 to 21:04:36): judged
    /// without their `over time` wording, every tick is still a cast, and one long after is not.
    #[test]
    fn a_hit_points_with_a_space_heal_ticks_as_a_cast_for_its_duration() {
        let held = HashSet::new();
        let mut r = RecentCasts::new();
        cast(&mut r, "Slugs Healing", 0);
        for ts in [4_000, 10_000, 17_000, 23_000, 29_000, 35_000, 41_000] {
            assert_eq!(
                heal_origin(&mut r, &held, &mine("Slugs Healing", ts)),
                SpellOrigin::Cast,
                "{ts}"
            );
        }
        assert_eq!(
            heal_origin(&mut r, &held, &mine("Slugs Healing", 200_000)),
            SpellOrigin::Proc
        );
    }

    /// Somebody else's heal: the DB alone speaks, and an unknown spell stays a cast.
    #[test]
    fn another_healer_is_judged_by_the_spell_db_alone() {
        let held = HashSet::new();
        let mut r = RecentCasts::new();
        let theirs = |spell| HealJudge {
            mine: false,
            ..mine(spell, 1_000)
        };
        assert_eq!(
            heal_origin(&mut r, &held, &theirs("Greater Healing")),
            SpellOrigin::Cast
        );
        assert_eq!(
            heal_origin(&mut r, &held, &theirs("Blood Draw Strike")),
            SpellOrigin::Proc
        );
        assert_eq!(
            heal_origin(&mut r, &held, &theirs("Not A Spell At All")),
            SpellOrigin::Cast
        );
    }

    /// A held instant clicky turns a cast-less heal into a click.
    #[test]
    fn a_held_clicky_is_a_click() {
        let held: HashSet<String> = [spell_canon_key("Healing")].into_iter().collect();
        let mut r = RecentCasts::new();
        assert_eq!(
            heal_origin(&mut r, &held, &mine("Healing", 1_000)),
            SpellOrigin::Click
        );
    }
}
