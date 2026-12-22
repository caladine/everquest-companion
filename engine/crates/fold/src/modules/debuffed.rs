//! `debuffed`: the detrimental spells that landed on you, for the debuff-on-you alert (queue item 7,
//! U2 of the 2026-12-22 user-asks scan; owner: "Queue it all and do it all"). The renderer names each
//! one with its cure and who in your group can cast it (`shared/debuffCure.ts`).
//!
//! It is its own module because the buffs model does not keep these: a mob's spell on you has no
//! cast line of yours to anchor it, and `buff_landing.rs` refuses an unanchored landing that is not
//! one beneficial spell. Here nothing is timed or drawn; a landing is a fact to announce, once.
//!
//! - A LANDING is a `buffApply` on `self` whose every candidate the catalog calls detrimental and
//!   states a duration for (an instant nuke's sentence lingers nothing). `You have been poisoned.`
//!   is sixteen spells; the landing keeps them all and names only what they agree on.
//! - CURES are the counters every candidate hangs on you (`spell_harm.rs`); `cureUnsure` when some
//!   candidate states another. EFFECTS are what any candidate states (slow, root, snare): Instill
//!   shares `Your feet adhere to the ground.` with five roots and states no effect line at all.
//! - A sentence a beneficial spell also prints is not kept: `You slow down.` is the Deeds' landing,
//!   Rejuvenation's landing and Selo's wear-off, and the line alone cannot say which.
//!
//! The last [`KEEP`] landings, oldest first. The log's times only; the renderer decides what is live.

use crate::event::{Event, Key, Kind};
use crate::message_overlay::message_text_of;
use crate::modules::buff_landing::candidates_of;
use crate::modules::buffs_shapes::spell_key;
use crate::spell_facts::{Nature, SpellFacts, SpellRow};
use crate::EqModule;
use serde::Serialize;
use serde_json::{json, Value};

/// How many landings the snapshot keeps. The renderer announces each once, by `seq`.
pub const KEEP: usize = 8;

/// One detrimental landing on you.
#[derive(Debug, Clone, PartialEq, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Landing {
    /// The line's fold position: the once-key.
    pub seq: i64,
    pub ts: i64,
    /// The sentence the game printed (`You have been poisoned.`).
    pub message: String,
    /// The spell, when the sentence is one spell's.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spell: Option<String>,
    /// Every spell the sentence could be, when it is more than one.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub candidates: Vec<String>,
    /// The longest duration the catalog states for any candidate.
    pub duration_ms: i64,
    /// The cure counters every candidate hangs on you: `poison`, `disease`, `curse`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cures: Vec<String>,
    /// Some candidate states a counter another does not: the cure is not known.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub cure_unsure: bool,
    /// What any candidate does besides: `slow`, `root`, `snare`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub effects: Vec<String>,
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct DebuffedModule {
    facts: SpellFacts,
    landings: Vec<Landing>,
    seq: i64,
    announce: crate::announce::Announce,
}

/// The items any list holds, in a fixed order.
fn any_of(lists: &[Vec<&'static str>], order: &[&'static str]) -> Vec<String> {
    order
        .iter()
        .filter(|k| lists.iter().any(|l| l.contains(k)))
        .map(|k| (*k).to_string())
        .collect()
}

/// The items every list holds, in the first list's order.
fn agreed(lists: &[Vec<&'static str>]) -> Vec<String> {
    let Some((first, rest)) = lists.split_first() else {
        return Vec::new();
    };
    first
        .iter()
        .filter(|k| rest.iter().all(|l| l.contains(k)))
        .map(|k| (*k).to_string())
        .collect()
}

impl DebuffedModule {
    pub fn new(facts: SpellFacts) -> Self {
        DebuffedModule {
            facts,
            ..Self::default()
        }
    }

    /// The landings, oldest first.
    #[must_use]
    pub fn landings(&self) -> &[Landing] {
        &self.landings
    }

    /// A `buffApply` on you. Returns whether a landing was kept.
    fn on_landing(&mut self, ev: &Event) -> bool {
        let text = message_text_of(ev.raw());
        let names: Vec<String> = {
            let mut n: Vec<String> = candidates_of(ev).into_iter().map(|c| c.name).collect();
            n.dedup();
            n
        };
        let facts = &self.facts;
        let rows: Vec<&SpellRow> = names
            .iter()
            .filter_map(|n| facts.get(&spell_key(n)))
            .collect();
        if rows.is_empty() || rows.len() != names.len() {
            return false;
        }
        if !rows.iter().all(|r| r.nature == Nature::Detrimental) {
            return false;
        }
        let Some(duration_ms) = rows
            .iter()
            .filter_map(|r| r.duration_ms)
            .max()
            .filter(|d| *d > 0)
        else {
            return false;
        };
        let cures: Vec<Vec<&'static str>> = rows.iter().map(|r| r.harm.cures()).collect();
        let effects: Vec<Vec<&'static str>> = rows.iter().map(|r| r.harm.effects()).collect();
        let landing = Landing {
            seq: ev.seq(),
            ts: ev.ts(),
            message: text.to_string(),
            spell: (rows.len() == 1).then(|| rows[0].name.clone()),
            candidates: if rows.len() > 1 {
                rows.iter().map(|r| r.name.clone()).collect()
            } else {
                Vec::new()
            },
            duration_ms,
            cure_unsure: cures.iter().any(|c| c != &cures[0]),
            cures: agreed(&cures),
            effects: any_of(&effects, &["slow", "root", "snare"]),
        };
        self.landings.push(landing);
        let over = self.landings.len().saturating_sub(KEEP);
        self.landings.drain(..over);
        true
    }
}

impl EqModule for DebuffedModule {
    crate::persist_state!(keep: [facts], shared: []);

    fn id(&self) -> &'static str {
        "debuffed"
    }

    fn reset(&mut self) {
        self.landings.clear();
        self.seq = 0;
        self.announce.reset();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        if ev.kind_of() == Kind::BuffApply
            && ev.str(Key::Target) == Some("self")
            && self.on_landing(ev)
        {
            self.announce.changed(self.seq);
        }
    }

    /// Moves when a landing is kept. See [`crate::announce`].
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    /// `{ landings: Landing[] }`, oldest first.
    fn snapshot(&self) -> Value {
        json!({ "seq": self.seq, "state": { "landings": self.landings } })
    }
}
