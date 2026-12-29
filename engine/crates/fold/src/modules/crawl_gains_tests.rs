//! What a Dungeon Crawl gave: `crawl_gains.rs` through the module that owns the runs.

use super::{Feed, SEB};
use serde_json::{json, Value};

impl Feed {
    fn raw(&mut self, ts: i64, kind: &str, text: &str, mut fields: Value) {
        fields["kind"] = json!(kind);
        fields["ts"] = json!(ts);
        fields["raw"] = json!(format!("[Sun Nov 29 20:19:04 2026] {text}"));
        self.ev(fields);
    }

    fn mote(&mut self, ts: i64, item: &str, from: &str) {
        self.raw(
            ts,
            "loot",
            "x",
            json!({ "item": item, "source": from, "disposition": "currency" }),
        );
    }

    fn corpse_coin(&mut self, ts: i64, text: &str) {
        self.raw(
            ts,
            "coin",
            &format!("You receive {text} from the corpse."),
            json!({ "source": "corpse" }),
        );
    }
}

/// The motes of a run's gains, and whether it has any.
fn motes_of(run: &Value) -> Option<i64> {
    let list = run["gains"]["potential"].as_array()?;
    Some(list.iter().filter_map(|p| p["c"].as_i64()).sum())
}

const MOTE: &str = "Mote of Major Potential";

/// Everything a run gives, up to its completion's second, and then its reward chest and the corpses it left; a mob slain
/// after the end leaves its corpse to what came after.
#[test]
fn a_runs_gains_end_with_it_but_for_its_chest_and_its_corpses() {
    let mut f = Feed::new();
    f.mote(500, MOTE, "a bat");
    f.create(1_000, "New Sebilis Expedition", 1);
    f.zone(10_000, SEB);
    f.mote(11_000, MOTE, "a spiderling");
    f.corpse_coin(11_000, "1 platinum and 2 gold");
    f.raw(12_000, "expGain", "x", json!({ "pct": 2.5 }));
    f.raw(12_500, "expGain", "x", json!({}));
    f.raw(
        13_000,
        "playerDeath",
        "x",
        json!({ "killer": "a skeleton" }),
    );
    f.raw(13_000, "playerDeath", "x", json!({}));
    f.raw(
        14_000,
        "loot",
        "You looted a Rusty Axe from a skeleton's corpse and sold it for 3 silver.",
        json!({ "item": "Rusty Axe", "source": "a skeleton", "disposition": "sold" }),
    );
    f.raw(
        14_100,
        "loot",
        "x",
        json!({ "item": "Bone Chips", "source": "a skeleton", "count": 2 }),
    );
    f.raw(
        14_200,
        "loot",
        "x",
        json!({ "item": "Bone Chips", "disposition": "destroyed", "count": 2 }),
    );
    f.raw(
        14_300,
        "coin",
        "You receive 9 platinum from Klok for the Opal(s).",
        json!({ "source": "vendor" }),
    );
    f.done(20_000);
    f.raw(20_000, "aaGain", "x", json!({ "amount": 1 }));
    f.mine(20_000, "a skeleton");
    f.mote(21_000, MOTE, "a skeleton");
    f.raw(
        22_000,
        "loot",
        "x",
        json!({ "item": "Fragment of Major Potential", "source": "Reward Chest", "count": 4 }),
    );
    f.mine(30_000, "a skeleton");
    f.raw(30_000, "expGain", "x", json!({ "pct": 1.0 }));
    f.corpse_coin(30_000, "5 platinum");
    f.mote(31_000, MOTE, "a skeleton");
    let run = f.state()["runs"][0].clone();
    assert_eq!(
        run["gains"],
        json!({
            "potential": [{ "n": MOTE, "c": 2 }, { "n": "Fragment of Major Potential", "c": 4 }],
            "items": [{ "n": "Bone Chips", "c": 2 }],
            "kept": 2, "sold": 1, "copper": 1230, "xpPct": 2.5, "xpUnstated": 1, "aa": 1, "deaths": 1
        })
    );
    assert_eq!(run["gains"], f.live()["gains"]);
}

/// Out to the open zone, which prints the instance's own line, and back in: what you loot outside is not the run's.
#[test]
fn what_you_loot_outside_the_instance_is_not_the_runs() {
    let mut f = Feed::new();
    f.create(1_000, "Kedge Keep", 1);
    f.zone(10_000, "Kedge Keep");
    f.mote(11_000, MOTE, "a");
    f.zone(20_000, "Kedge Keep");
    f.mote(21_000, MOTE, "b");
    f.zone(30_000, "East Freeport");
    f.mote(31_000, MOTE, "c");
    f.zone(40_000, "Kedge Keep");
    f.mote(41_000, MOTE, "d");
    f.zone(50_000, "Kedge Keep");
    f.mote(51_000, MOTE, "e");
    f.done(60_000);
    assert_eq!(motes_of(&f.state()["runs"][0]), Some(2));
}

/// A completion where the tracker says you are outside: what the run gave is unknown, never a partial count.
#[test]
fn a_run_the_log_does_not_place_has_no_gains() {
    let mut f = Feed::new();
    f.create(1_000, "Kedge Keep", 1);
    f.zone(10_000, "Kedge Keep");
    f.mote(11_000, MOTE, "a");
    f.zone(20_000, "Kedge Keep");
    f.done(30_000);
    let run = f.state()["runs"][0].clone();
    assert_eq!(run["doneTs"], 30_000, "the run itself still counts");
    assert_eq!(run.get("gains"), None);
}

/// Only the newest finished run keeps the names of its other loot.
#[test]
fn older_runs_drop_their_item_names() {
    let mut f = Feed::new();
    for at in [0, 100_000] {
        f.create(at + 1_000, "Kedge Keep", at);
        f.zone(at + 10_000, "Kedge Keep");
        f.raw(
            at + 11_000,
            "loot",
            "x",
            json!({ "item": "Bone Chips", "source": "a" }),
        );
        f.done(at + 20_000);
    }
    let runs = f.state()["runs"].clone();
    assert_eq!(
        (
            runs[0]["gains"].get("items"),
            runs[0]["gains"]["kept"].as_i64()
        ),
        (None, Some(1))
    );
    assert_eq!(runs[1]["gains"]["items"][0]["n"], "Bone Chips");
}

/// Back to the instance's line from the open zone, which a `/pickzone` prints too. The open tier's line again proves the
/// stretch was the open zone's, so its loot is taken off; a stretch nothing settled leaves the run unknown.
#[test]
fn a_stretch_that_may_be_the_open_zone_is_never_counted_as_the_runs() {
    const KEDGE4: &str = "Kedge Keep 4 (Refined)";
    let out_and_back = || {
        let mut f = Feed::new();
        f.create(1_000, "Kedge Keep", 1);
        f.zone(10_000, KEDGE4);
        f.mote(11_000, MOTE, "a");
        f.zone(20_000, "Kedge Keep");
        f.zone(600_000, KEDGE4);
        f.mote(601_000, MOTE, "b");
        f
    };
    let mut proved = out_and_back();
    proved.zone(610_000, KEDGE4);
    assert_eq!(motes_of(&proved.live()), Some(1));
    let mut open = out_and_back();
    open.zone(610_000, "East Freeport");
    assert_eq!(motes_of(&open.live()), None);
}
