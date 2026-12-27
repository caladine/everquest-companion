//! A debuff the log never names, put on the mob by the damage of the spell that carries it.
//!
//! One pair, on purpose. Of the 20 catalog rows with an `N% chance · X` effect (2026-12-27), the Dirge
//! is the only instant spell that leaves X on a mob. Five are bard chants with a duration, and a row,
//! of their own; one names no X; the rest are forms, familiars and illusions on the caster or group.
//! So no general rule reads that effect line.
//!
//! The damage line names its caster and prints only when the Dirge got through, so it needs no cast
//! anchor and a resist opens nothing. Whose Dirge counts is the landing gate's own answer: yours, or a
//! caster on the externals list.
//!
//! Nothing in the log ends an Echo, so its landings go at their stated end, with no wait for a line.

use crate::event::{Event, Key, Kind};
use crate::modules::buff_rounds::HoldGroup;
use crate::modules::buffs::{BuffsCore, BuffsModule};
use crate::modules::buffs_instance_rules::hygiene_cap;
use crate::modules::buffs_instances::LandingSpec;
use crate::modules::buffs_shapes::spell_key;
use crate::modules::buffs_view::ActiveBuff;
use eqlog::names::id_key_ref;

/// The spell whose damage line proves the landing. A rank tail is folded away by [`spell_key`].
const DIRGE: &str = "Denon's Desperate Dirge";
/// What it leaves on the mob; the row is `spellAdditionsList.ts`'s, 12 seconds.
const ECHO: &str = "Denon's Desperate Echo";

/// [`ECHO`] under [`spell_key`].
const ECHO_KEY: &str = "denons desperate echo";

/// Is this damage line's spell the Dirge, at any rank? The first letter answers nearly every line.
fn is_dirge(skill: &str) -> bool {
    skill.starts_with('D') && spell_key(skill) == spell_key(DIRGE)
}

/// How long a row may stand before the sweep sheds its oldest landing. An Echo's is its stated
/// duration (a choice of the player's included); every other row keeps the ordinary long stop.
pub fn long_stop(key: &str, a: &ActiveBuff, db_ms: Option<i64>) -> f64 {
    match a.overlay_duration_ms.filter(|_| key == ECHO_KEY) {
        // The sweep sheds a landing PAST the cap, and this one is over AT its duration.
        Some(ms) => (ms - 1) as f64,
        None => hygiene_cap(a, db_ms),
    }
}

/// Add a landing to its row's group. The Dirge cannot hit a mob that still has the Echo, so a second
/// hit on a name the world shares is another mob of that name. A name of its own is one mob, whose
/// Echo ended a little early, and starts over.
pub fn land(group: &mut HoldGroup, key: &str, spec: &LandingSpec) {
    // Mid-sentence, EQ capitalises only a name of its own (`You hit froglok jin shaman for ...`).
    let shared_name = !spec.target.starts_with(char::is_uppercase);
    if key == ECHO_KEY && shared_name {
        group.append(spec.ts);
    } else {
        group.land(spec.ts, spec.candidates.is_some());
    }
}

impl BuffsModule {
    /// The Dirge hit something: its Echo is on it now. True when a row was drawn.
    pub(super) fn land_echo(&mut self, ev: &Event, core: &mut BuffsCore) -> bool {
        if ev.kind_of() != Kind::Damage || !is_dirge(ev.str(Key::Skill).unwrap_or_default()) {
            return false;
        }
        let target = ev.str(Key::Target).unwrap_or_default();
        let caster = core
            .anchors
            .trusted_caster(ev.str(Key::Attacker).unwrap_or_default());
        let duration_ms = core.stats.db_duration_for(ECHO_KEY);
        // A Dirge sung at you puts nothing on a mob.
        if caster.is_none() || target.is_empty() || id_key_ref(target) == "you" {
            return false;
        }
        let spec = LandingSpec {
            target: target.to_string(),
            ts: ev.ts(),
            illusion: false,
            duration_ms,
            caster,
            line_key: None,
            // The Dirge's rank is not the Echo's: at rank VIII the game still states 0:12.
            cast_name: None,
            candidates: None,
            permanent_illusion_owned_ts: None,
        };
        self.inst
            .apply_message_buff(ECHO, &spec, &mut core.stats, &mut self.pets);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_key_is_the_names_own_and_every_rank_is_the_dirge() {
        assert_eq!(ECHO_KEY, spell_key(ECHO));
        assert!(is_dirge("Denon's Desperate Dirge"));
        assert!(is_dirge("Denon's Desperate Dirge VIII"));
        assert!(is_dirge("Denon`s Desperate Dirge X"));
        assert!(!is_dirge("Denon's Disruptive Discord"));
    }
}
