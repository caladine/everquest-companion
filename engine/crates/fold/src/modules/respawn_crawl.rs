//! Dungeon Crawls keep no respawn clock (owner, 2026-11-03: "dungeon crawls never respawn"; the
//! 2026-12-22 scan of other EQL apps' asks, theme 2: "turn off in crawls"). A crawl is a private
//! instance, and the log names it only at its end: `You have completed the Dungeon Crawl and earned
//! reward loot!` (MEASURED.md, "Places of a zone": a crawl keeps the plain zone line, so no zone line
//! can say it). So each private instance's learned gaps are noted as they are kept, and the
//! completion takes them back, drops the instance's clocks and refuses its later kills. In a crawl
//! a "gap" is only another mob of the same name met a minute on (`a mist wraith`), never a respawn.
//!
//! What a crawl shows before its completion is not known to be a crawl's: a watched mob's clock
//! there runs until the completion line, then goes. A child module of `respawn`, for its fields.

use super::places::{clock_id, learned_place, zone_base};
use super::RespawnModule;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// One learned gap as `LearnedStore::record` kept it: its id, the gap and the death that ended it.
type Taught = (String, i64, i64);

/// The gaps each private instance taught, and the crawl that finished.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub(super) struct CrawlStays {
    /// By the stay's zone (`<zone line> [instance N]`). Only private instances: a crawl is one.
    taught: BTreeMap<String, Vec<Taught>>,
    /// The instance whose completion line came: nothing in it is a respawn.
    done: Option<String>,
}

/// The stay was a private instance (`respawn_places.rs` tags it so).
fn is_private(zone: &str) -> bool {
    zone.contains(" [instance ")
}

impl CrawlStays {
    pub(super) fn clear(&mut self) {
        self.taught.clear();
        self.done = None;
    }

    /// A finished crawl's stay: its kills start no clock and teach no gap.
    pub(super) fn is_done(&self, zone: &str) -> bool {
        self.done.as_deref() == Some(zone)
    }

    /// A gap the stay `zone` taught, kept to be taken back if the stay proves a crawl.
    pub(super) fn taught(&mut self, zone: &str, gap: i64, end: i64, key: &str) {
        if !is_private(zone) {
            return;
        }
        let id = clock_id(learned_place(zone), key);
        self.taught
            .entry(zone.to_string())
            .or_default()
            .push((id, gap, end));
    }

    /// The zone's instances closed, all but `keep` (`respawn_places.rs close_private`): what they
    /// taught is kept for good.
    pub(super) fn closed(&mut self, base: &str, keep: Option<&str>) {
        self.taught
            .retain(|zone, _| zone_base(zone) != base || keep == Some(zone.as_str()));
    }
}

impl RespawnModule {
    /// `You have completed the Dungeon Crawl`: the private instance you stand in was a crawl. Its gaps
    /// leave the learned store, its clocks go, and its later kills are refused.
    pub(super) fn crawl_done(&mut self) {
        if !is_private(&self.zone) {
            return;
        }
        let zone = self.zone.clone();
        for (id, gap, end) in self.crawl.taught.remove(&zone).unwrap_or_default() {
            self.learned.retract(&id, gap, end);
        }
        let clocks: Vec<String> = self
            .history
            .iter()
            .filter(|(_, h)| h.zone == zone)
            .map(|(k, _)| k.to_string())
            .collect();
        for k in &clocks {
            self.history.remove(k);
        }
        self.awaiting.clear();
        self.crawl.done = Some(zone);
        self.rev += 1;
    }
}
