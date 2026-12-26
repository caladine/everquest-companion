//! Whose mob is a line that names your pet: your pet itself, or a hostile twin of a CHARMED one (its
//! name is every other such mob's too). What `routing.rs` asks before it books a hit on the name.

use crate::combat::aggregate::DamageEvent;
use crate::combat::routing::Attribution;
use crate::combat::state::EngineState;
use eqlog::names::id_key_ref;

/// Is a player's hit on your pet's name a hit on a hostile twin of it? Yes for a CHARMED pet: the
/// game lets no player hurt a group mate's pet, and the room is full of mobs with its name. A
/// summoned pet has no hostile twin. A player a charm line has named is refused: while charmed they
/// can hit your pet itself. A damage-over-time tick is the other exception (`tick_on_lone_pet`).
pub(super) fn hits_pets_twin(st: &EngineState, attacker_key: &str, target_key: &str) -> bool {
    st.world.is_charmed_pet(target_key) && !st.charm.ever_charmed(attacker_key)
}

/// A player's damage-over-time tick on your charmed pet's name while no hostile twin is live: the
/// spell was on the mob before you charmed it, so it is no evidence of a twin.
pub(super) fn tick_on_lone_pet(st: &EngineState, ev: &DamageEvent<'_>) -> bool {
    if ev.dtype != "dot" || id_key_ref(ev.attacker) == "you" {
        return false;
    }
    let target = id_key_ref(ev.target);
    st.world.is_charmed_pet(&target) && !st.world.has_hostile(&target)
}

/// Twin evidence: You→pet-name, a member→charmed-pet-name, or same-name→same-name, proves a hostile
/// twin co-exists with the pet; ensure the world model has a second instance so the two resolve to
/// distinct identities.
pub(super) fn note_twin(st: &mut EngineState, at: &Attribution, ev: &DamageEvent<'_>) {
    let on_twin = match at {
        Attribution::OutYou | Attribution::OutMember => {
            st.pet_names.contains(id_key_ref(ev.target).as_ref())
        }
        Attribution::OutPet { ambiguous, .. } => *ambiguous,
        _ => false,
    };
    if on_twin {
        st.world.note_twin_evidence(ev.target, ev.ts);
        st.drain_retirements();
    }
}

/// Is a recorded combatant's line at this target one the meter does not model: at you, at a friend,
/// at another recorded combatant? Two exceptions.
///
/// A PROVEN player's hit on your charmed pet's name is a hit on its hostile twin (`hits_pets_twin`);
/// an unproven name stays refused, since a one-word named mob fighting your pet looks the same.
///
/// And a one-word named mob can be recorded before anything shows it is a mob (`Undertow hits
/// Malkil`): once you have struck it, or it has struck you, hits on it count. A PROVEN player's hit
/// on it counts at once: a player fights mobs.
pub(super) fn refuses_target(st: &EngineState, attacker_key: &str, target_key: &str) -> bool {
    if st.pet_names.contains(target_key) {
        return !(st.is_known_player(attacker_key) && hits_pets_twin(st, attacker_key, target_key));
    }
    let proven_mob = st.ever_struck.contains(target_key)
        || st.others.is_hostile(target_key)
        || st.is_known_player(attacker_key);
    st.friendly_person(target_key) || (st.others.is_recorded(target_key) && !proven_mob)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::combat::routing::classify;

    /// A group mate's hit on the name is on a hostile twin while the pet is CHARMED, and nothing
    /// while it is summoned.
    #[test]
    fn a_member_hitting_a_pet_name_is_outgoing_only_for_a_charmed_pet() {
        let mut st = EngineState::new();
        st.world.claim("Jabartik", 0);
        st.note_pet("jabartik");
        st.world.charm("a fire giant warrior", 0);
        st.note_pet("a fire giant warrior");
        st.roster.admitted.insert("malkil".to_string());
        assert_eq!(
            classify(&st, "Malkil", "a fire giant warrior"),
            Attribution::OutMember
        );
        assert_eq!(classify(&st, "Malkil", "Jabartik"), Attribution::Ignore);
    }
}
