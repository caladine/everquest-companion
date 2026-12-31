//! What a Dungeon Crawl run gave you (owner, 2026-12-29: a best dungeon for motes, and a summary of the last crawl):
//! motes and fragments by name, the other loot, coin, kill experience, ability points and deaths. `crawl_kills.rs`
//! holds the runs; this file says what belongs to one.
//!
//! - Something is the run's when you stood in the run's own instance. That is `loot_place.rs`'s question, so it is
//!   asked there: the instance and the open zone print the same zone line, and only the tracker tells a step out from a
//!   step back in. A stretch it takes back (`was_open`) is taken off again.
//! - The run ends at its completion's second, as its kills do. After it only the crawl's own reward counts, `Reward
//!   Chest` (0 to 283 s later in the owner's 126 runs, always before leaving), and a corpse whose mob has not
//!   been slain again since: it died in the run. A corpse of a name slain after the end may be either, and is left out.
//! - UNKNOWN IS NOT ZERO. A run the tracker lost (its completion lands where the tracker says you are not), or one with
//!   gains in a stretch nothing placed, has no `gains`.
//! - Coin is what the log prices here: corpse coin and loot sold as it dropped. Loot you kept has no price yet.
//! - The crawl's own reward experience prints no amount (`You gained reward experience from the Dungeon Crawl!`), so
//!   `xp_pct` is the kills', in percent of a level, and `xp_unstated` counts the kills that printed none (at the cap).

use super::loot_place::PlaceTrack;
use super::progression_ledger::copper_of;
use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use eqlog::names::id_key;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// The crawl's own reward container, as its loot lines name it.
const CHEST: &str = "Reward Chest";
/// A bare `You died.` this soon after a `slain by` line is the same death told twice.
const SAME_DEATH_MS: i64 = 1000;

/// One item name and how many of it, stacks summed.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Named {
    n: String,
    c: i64,
}

/// What one run gave.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Gains {
    /// Motes and fragments, by the item's name.
    potential: Vec<Named>,
    /// Other loot you kept, by name. On the live run and the newest finished one only.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    items: Vec<Named>,
    /// Other loot, stacks summed: kept, and sold as it dropped.
    kept: i64,
    sold: i64,
    copper: i64,
    /// Percent of a level, from the kills that stated one.
    xp_pct: f64,
    xp_unstated: i64,
    aa: i64,
    deaths: i64,
}

impl Gains {
    /// A destroyed item was kept or sold by nobody. False when nothing was counted, here and below.
    fn loot(&mut self, ev: &Event) -> bool {
        if ev.str("disposition") == Some("destroyed") {
            return false;
        }
        self.copper += copper_of(ev).unwrap_or(0);
        let item = ev.str("item").unwrap_or_default();
        let count = ev.int("count").unwrap_or(1);
        if is_potential(item) {
            add(&mut self.potential, item, count);
        } else if ev.str("disposition") == Some("sold") {
            self.sold += count;
        } else {
            self.kept += count;
            add(&mut self.items, item, count);
        }
        true
    }

    /// Coin off a corpse (never a vendor's), experience and ability points.
    fn earn(&mut self, ev: &Event) -> bool {
        match ev.kind_of() {
            Kind::Coin if ev.str("source") == Some("corpse") => {
                self.copper += copper_of(ev).unwrap_or(0);
            }
            Kind::ExpGain => match ev.f64("pct") {
                Some(pct) => self.xp_pct += pct,
                None => self.xp_unstated += 1,
            },
            Kind::AaGain => self.aa += ev.int("amount").unwrap_or(1),
            _ => return false,
        }
        true
    }

    /// The runs list keeps names for its newest run only.
    pub fn drop_items(&mut self) {
        self.items.clear();
    }
}

fn add(list: &mut Vec<Named>, item: &str, count: i64) {
    match list.iter_mut().find(|x| x.n == item) {
        Some(x) => x.c += count,
        None => list.push(Named {
            n: item.to_string(),
            c: count,
        }),
    }
}

/// `Mote of Major Potential`, `Fragment of Potential` (`shared/xpOverlay.ts isMote`, `isFragment`).
fn is_potential(item: &str) -> bool {
    item.starts_with("Mote of ")
        || (item.starts_with("Fragment of ") && item.ends_with(" Potential"))
}

/// Which run an event is measured against.
#[derive(Clone, Copy)]
pub struct Bounds {
    pub start: i64,
    pub done: Option<i64>,
}

impl Bounds {
    /// Up to the completion's own second.
    fn runs_at(self, ts: i64) -> bool {
        self.done.is_none_or(|d| ts / 1000 <= d / 1000)
    }
}

/// Where you stand, and what the current stretch of the run may still have to give back.
#[derive(Default, Serialize, Deserialize)]
pub struct GainTrack {
    place: PlaceTrack,
    /// The run's gains when this stretch began.
    mark: Option<Gains>,
    /// Mobs slain since the completion.
    slain_after: HashSet<String>,
    last_death: Option<i64>,
}

impl GainTrack {
    pub fn new(me: Option<&str>) -> Self {
        GainTrack {
            place: PlaceTrack::new(me),
            ..Self::default()
        }
    }

    pub fn clear(&mut self) {
        self.place.clear();
        self.mark = None;
        self.slain_after.clear();
        self.last_death = None;
    }

    fn inside(&self, run: Bounds) -> bool {
        self.place.here().is_some_and(|h| h.stay == run.start)
    }

    /// Before `crawl_kills` reads the zone line: closes the stretch it ends. True when `gains` moved.
    pub fn leave(&mut self, ts: i64, line: &str, gains: Option<&mut Option<Gains>>) -> bool {
        let unsure = self.place.is_unsure();
        let was_open = self.place.on_zone(ts, line);
        self.slain_after.clear();
        let Some(gains) = gains.filter(|g| unsure && g.is_some() && **g != self.mark) else {
            return false;
        };
        *gains = if was_open { self.mark.take() } else { None };
        true
    }

    /// After it: the stretch that begins, with what the run has so far.
    pub fn enter(&mut self, gains: Option<&Option<Gains>>) {
        self.mark = gains.cloned().flatten();
    }

    /// The completion. Standing anywhere but in the run's instance, the tracker lost it: unknown.
    pub fn on_done(&mut self, run: Bounds, gains: &mut Option<Gains>) {
        if !self.inside(run) {
            *gains = None;
        }
        self.place.on_done();
    }

    /// The lines that say where you are. True when `gains` moved: the stretch was the open world's.
    pub fn track(&mut self, ev: &Event, gains: Option<&mut Option<Gains>>) -> bool {
        match ev.kind_of() {
            Kind::InstanceCreate => self.place.on_create(
                ev.ts(),
                ev.str("zone").unwrap_or_default(),
                ev.int("instance"),
            ),
            Kind::SessionStart => self.place.on_login(),
            Kind::CastBegin | Kind::OtherCastBegin => {
                self.place
                    .on_cast(ev.ts(), ev.str("spell").unwrap_or_default());
            }
            Kind::Unknown | Kind::SelfWho => {
                let open = self.place.on_line(ev.ts(), message_text_of(ev.raw()));
                if let Some(gains) = gains.filter(|g| open && g.is_some() && **g != self.mark) {
                    *gains = self.mark.clone();
                    return true;
                }
            }
            _ => {}
        }
        false
    }

    /// A slain line: past the completion its corpse is no longer the run's.
    pub fn slain(&mut self, ts: i64, name: &str, run: Bounds) {
        if !run.runs_at(ts) {
            self.slain_after.insert(id_key(name));
        }
    }

    /// Loot, coin, experience, an ability point or your death. True when `gains` moved.
    pub fn take(&mut self, ev: &Event, run: Bounds, gains: &mut Option<Gains>) -> bool {
        if !self.inside(run) {
            return false;
        }
        let Some(g) = gains.as_mut() else {
            return false;
        };
        let during = run.runs_at(ev.ts());
        match ev.kind_of() {
            Kind::Loot if during || self.is_runs(ev) => g.loot(ev),
            Kind::PlayerDeath if during => self.died(ev, g),
            _ => during && g.earn(ev),
        }
    }

    /// One death can print two lines: a bare `You died.` right after another is the same one.
    fn died(&mut self, ev: &Event, g: &mut Gains) -> bool {
        let bare = ev.str("killer").unwrap_or_default().is_empty();
        let again = |t| ev.ts() - t <= SAME_DEATH_MS;
        if bare && self.last_death.is_some_and(again) {
            return false;
        }
        self.last_death = Some(ev.ts());
        g.deaths += 1;
        true
    }

    /// Looted after the completion: is it the run's own?
    fn is_runs(&self, ev: &Event) -> bool {
        match ev.str("source") {
            Some(CHEST) => true,
            Some(mob) => !self.slain_after.contains(&id_key(mob)),
            None => false,
        }
    }
}
