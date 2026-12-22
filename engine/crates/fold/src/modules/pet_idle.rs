//! `petIdle`: whether your pet is swinging while you fight, for the pet idle alert (competitor plan
//! W7, owner 2026-12-22: "make our apps have as many (reasonable) features"). A pet that stands
//! still in a fight is a silent loss of damage; the renderer warns once the pet has not swung for
//! the player's delay (`shared/petIdle.ts`), through the Alerts tab's seeded 'petIdle' alert.
//!
//! This module only keeps the facts, as log times; the clock and the delay are the renderer's.
//!
//! - YOUR PET is a name the log bound to you, the way `crawlKills` binds it (`Pets`: a pet-claim tell
//!   `Attacking <mob> Master.`, `My leader is <You>.`, a charm). An unbound pet is never assumed, so a
//!   pet the log never named draws no warning at all.
//! - A SWING is a melee line by your pet, landed or not (`Jaber slashes ...`, `Jaber tries to crush
//!   ..., but misses!`). Any of your pets swinging counts.
//! - A FIGHT is you in blows: a damage or miss line by you on someone else, or by someone else on
//!   you. A gap of `ENGAGE_GAP_MS` with neither ends it; the next blow starts a new fight.
//! - HOLDS, each a reason not to warn, as the log shows them:
//!   - `dead`: your pet's death line. Cleared by that pet's next swing or claim.
//!   - `backed`: your pet said `Sorry, Master... calming down.` (back off), `Now regrouping, master.`
//!     or `That is not a legal target.`. For the rest of that fight; a swing, a claim tell or the
//!     next fight clears it.
//!   - `holding`: `Now holding, Master.  I will not start new attacks until ordered.`. Until the pet
//!     swings or is ordered to attack (its claim tell).
//!   - `feign`: a Feign Death skill line (`You have become better at Feign Death!`). The game prints
//!     no success line for a feign (MEASURED.md, "Feign Death"), so the skill line is the only sign
//!     and the hold lasts the fight. `You are no longer feigning death` ends it.
//! - Your death or a zone line that drops a charm forgets the pet (it is gone with you); a rebirth
//!   clears everything.

use super::crawl_kills_rules::Pets;
use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use crate::EqModule;
use eqlog::names::id_key_ref;
use serde::Serialize;
use serde_json::{json, Value};

/// How long a fight lasts with no blow by you or at you. Mobs swing every 2 to 4 s and spells land
/// every few seconds, so a longer gap is the fight over (or a feign that worked).
pub const ENGAGE_GAP_MS: i64 = 8_000;

/// The kinds `fold` reads; every other line passes untouched.
const WATCHED: [Kind; 12] = [
    Kind::Epoch,
    Kind::PetClaim,
    Kind::Charm,
    Kind::Uncharm,
    Kind::Zone,
    Kind::Damage,
    Kind::Miss,
    Kind::Death,
    Kind::PlayerDeath,
    Kind::PetSay,
    Kind::SkillUp,
    Kind::Unknown,
];

/// Why the alert is held. `None` warns when the pet is idle.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
enum Hold {
    Dead,
    Backed,
    Holding,
    Feign,
}

/// What the renderer reads: `{ pet, seenTs, swingTs?, fightTs?, engagedTs?, hold? }`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct PetState {
    /// Your pet's name as printed, the one seen last.
    pet: String,
    /// The last line that showed the pet: a claim, a swing, a say, a blow on it.
    seen_ts: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    swing_ts: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    hold: Option<Hold>,
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct PetIdleModule {
    pets: Pets,
    pet: Option<PetState>,
    /// The first blow of the current fight, and the last.
    fight_ts: Option<i64>,
    engaged_ts: Option<i64>,
    seq: i64,
    announce: crate::announce::Announce,
}

fn is_you(name: &str) -> bool {
    id_key_ref(name) == "you"
}

impl PetIdleModule {
    pub fn new() -> Self {
        Self::default()
    }

    fn clear(&mut self) {
        self.pets.clear();
        self.pet = None;
        self.fight_ts = None;
        self.engaged_ts = None;
    }

    /// The pet showed itself at `ts`: it becomes the pet the state names.
    fn saw(&mut self, name: &str, ts: i64) -> &mut PetState {
        let pet = self.pet.get_or_insert_with(PetState::default);
        if pet.pet != name {
            *pet = PetState {
                pet: name.to_string(),
                ..PetState::default()
            };
        }
        pet.seen_ts = ts;
        pet
    }

    fn on_claim(&mut self, name: &str, tell: bool, ts: i64) {
        self.pets.claim(name);
        let pet = self.saw(name, ts);
        // An attack order ends every hold; `/pet who leader` only shows the pet is alive.
        if tell || pet.hold == Some(Hold::Dead) {
            pet.hold = None;
        }
    }

    /// A damage or miss line: your pet's swing, your fight, or a blow on your pet. A melee damage
    /// line or a miss with a verb is a swing; a spell is not.
    fn on_blow(&mut self, ev: &Event) {
        let ts = ev.ts();
        let melee = match ev.kind_of() {
            Kind::Damage => ev.str("dtype") == Some("melee"),
            _ => ev.str("verb").is_some(),
        };
        let attacker = ev.str("attacker").unwrap_or_default();
        let target = ev.str("target").unwrap_or_default();
        if !attacker.is_empty() && self.pets.is_mine(attacker) {
            if melee {
                let pet = self.saw(attacker, ts);
                pet.swing_ts = Some(ts);
                pet.hold = None;
            } else {
                self.saw(attacker, ts);
            }
            return;
        }
        if !target.is_empty() && self.pets.is_mine(target) {
            self.saw(target, ts);
            return;
        }
        let yours = is_you(attacker) && !target.is_empty() && !is_you(target);
        let at_you = is_you(target) && !attacker.is_empty() && !is_you(attacker);
        if yours || at_you {
            self.engage(ts);
        }
    }

    /// A blow by you or at you: the fight goes on, or a new one starts after a gap.
    fn engage(&mut self, ts: i64) {
        let fresh = self.engaged_ts.is_none_or(|t| ts - t > ENGAGE_GAP_MS);
        if fresh {
            self.fight_ts = Some(ts);
            if let Some(pet) = self.pet.as_mut() {
                if matches!(pet.hold, Some(Hold::Backed | Hold::Feign)) {
                    pet.hold = None;
                }
            }
        }
        self.engaged_ts = Some(ts);
    }

    fn hold(&mut self, hold: Hold) {
        if let Some(pet) = self.pet.as_mut() {
            pet.hold = Some(hold);
        }
    }

    fn on_say(&mut self, name: &str, say: &str, ts: i64) {
        if !self.pets.is_mine(name) {
            return;
        }
        self.saw(name, ts);
        match say {
            "calm" | "regroup" | "illegalTarget" => self.hold(Hold::Backed),
            "hold" => self.hold(Hold::Holding),
            _ => {}
        }
    }

    fn on_death(&mut self, name: &str) {
        let current = self.pet.as_ref().is_some_and(|p| p.pet == name);
        if current && self.pets.is_mine(name) {
            self.hold(Hold::Dead);
        }
    }

    /// An unparsed line: the end of a feign.
    fn on_line(&mut self, ev: &Event) {
        let text = message_text_of(ev.raw());
        let feigning = self
            .pet
            .as_ref()
            .is_some_and(|p| p.hold == Some(Hold::Feign));
        if feigning && text.starts_with("You are no longer feigning death") {
            self.hold_off();
        }
    }

    fn hold_off(&mut self) {
        if let Some(pet) = self.pet.as_mut() {
            pet.hold = None;
        }
    }

    /// The pet is gone: your death, or a zone line that ended its charm.
    fn forget_pet(&mut self) {
        self.pet = None;
        self.fight_ts = None;
        self.engaged_ts = None;
    }

    fn state(&self) -> Value {
        let Some(pet) = self.pet.as_ref() else {
            return Value::Null;
        };
        let mut v = serde_json::to_value(pet).unwrap_or(Value::Null);
        if let (Some(fight), Some(engaged)) = (self.fight_ts, self.engaged_ts) {
            v["fightTs"] = json!(fight);
            v["engagedTs"] = json!(engaged);
        }
        v
    }

    /// What `state` publishes, cheaply, to tell whether an event moved it.
    fn published(&self) -> (Option<PetState>, Option<i64>, Option<i64>) {
        (self.pet.clone(), self.fight_ts, self.engaged_ts)
    }

    fn on_charm(&mut self, mob: &str, ts: i64) {
        self.pets.charm(mob);
        self.saw(mob, ts).hold = None;
    }

    fn on_uncharm(&mut self, mob: &str) {
        self.pets.uncharm(mob);
        if self.pet.as_ref().is_some_and(|p| p.pet == mob) {
            self.forget_pet();
        }
    }

    /// A zone line ends the fight, and a charm with it.
    fn on_zone(&mut self) {
        self.pets.zoned();
        self.fight_ts = None;
        self.engaged_ts = None;
        let gone = self
            .pet
            .as_ref()
            .is_some_and(|p| !self.pets.is_mine(&p.pet));
        if gone {
            self.forget_pet();
        }
    }

    /// One event, folded.
    fn fold(&mut self, ev: &Event) {
        let ts = ev.ts();
        let name = ev.str("name").unwrap_or_default();
        let mob = ev.str("mob").unwrap_or_default();
        match ev.kind_of() {
            Kind::Epoch => self.clear(),
            Kind::PetClaim => self.on_claim(name, ev.str("via") == Some("tell"), ts),
            Kind::Charm => self.on_charm(mob, ts),
            Kind::Uncharm => self.on_uncharm(mob),
            Kind::Zone => self.on_zone(),
            Kind::Damage | Kind::Miss => self.on_blow(ev),
            Kind::Death => self.on_death(name),
            Kind::PlayerDeath => self.forget_pet(),
            Kind::PetSay => self.on_say(name, ev.str("say").unwrap_or_default(), ts),
            Kind::SkillUp if ev.str("skill") == Some("Feign Death") => self.hold(Hold::Feign),
            Kind::Unknown => self.on_line(ev),
            _ => {}
        }
    }
}

impl EqModule for PetIdleModule {
    crate::persist_state!(keep: [], shared: []);

    fn id(&self) -> &'static str {
        "petIdle"
    }

    fn reset(&mut self) {
        self.clear();
        self.seq = 0;
        self.announce.reset();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        if !WATCHED.contains(&ev.kind_of()) {
            return;
        }
        let before = self.published();
        self.fold(ev);
        if self.published() != before {
            self.announce.changed(self.seq);
        }
    }

    /// Moves when the pet, its last swing, the fight or a hold moves. See [`crate::announce`].
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    /// `{ pet, seenTs, swingTs?, hold?, fightTs?, engagedTs? } | null`.
    fn snapshot(&self) -> Value {
        json!({ "seq": self.seq, "state": self.state() })
    }
}

#[cfg(test)]
#[path = "pet_idle_tests.rs"]
mod tests;
