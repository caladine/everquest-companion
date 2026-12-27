//! `WorldModel::death` when something else slew your pet's name: the pet, or a twin of it?

use super::{DeathResolution, PetKind, WorldModel};
use eqlog::names::{is_summoned_pet_name, owner_named_by_pet};

impl WorldModel {
    /// `death()` case 2b: a charmed pet of `name` is live and the killer is a different name, so
    /// that killer was fighting something named `name`. The bias is away from retiring the pet: the
    /// twin is preferred, and with no twin a twin SLOT is spawned and retired instead of the pet. A
    /// SUMMONED pet has no hostile twin (another player's pet of its name is `pettwin.rs`'s), so with
    /// none live the death is its own. The name must be one a summoned pet can have: a Master tell
    /// from a charmed mob whose charm was not seen binds it as SUMMONED too, and that one has twins.
    pub(super) fn death_by_foreign_killer(
        &mut self,
        key: &str,
        name: &str,
        ts: i64,
        pet: usize,
        hostile: Option<usize>,
        kk: &str,
    ) -> DeathResolution {
        let pet_tanked = self.pet_tanked_by.get(&pet).is_some_and(|s| s.contains(kk));
        let summoned = self.insts[pet].pet_kind == Some(PetKind::Summoned)
            && (is_summoned_pet_name(key) || owner_named_by_pet(name).is_some());
        if (pet_tanked || summoned) && hostile.is_none() {
            self.end(pet, ts);
            return DeathResolution {
                was_pet: true,
                ambiguous: false,
                reason: format!("pet slain by {kk}"),
            };
        }
        if let Some(hostile) = hostile {
            self.end(hostile, ts);
            return DeathResolution {
                was_pet: false,
                ambiguous: pet_tanked,
                reason: if pet_tanked {
                    format!("ambiguous: pet also tanked {kk}; kept pet, retired twin")
                } else {
                    format!("hostile twin slain by {kk}")
                },
            };
        }
        // No hostile twin AND no evidence the pet tanked this killer: the killer was fighting a
        // same-named mob we had not separately instanced. Spawn+retire a hostile twin slot; keep
        // the pet, flag ambiguity — never silently kill the pet.
        let ghost = self.spawn(key, name, ts, None);
        self.end(ghost, ts);
        DeathResolution {
            was_pet: false,
            ambiguous: true,
            reason: format!("ambiguous: {kk} slew a {name}; kept pet"),
        }
    }
}
