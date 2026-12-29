//! Two live pets with one name: yours and somebody else's (owner, 2026-12-22, Q23; bug test row 14).
//!
//! Summoned pets are named from a small table, so a group mate's pet can carry your live pet's
//! name. The log names a pet by name only, so the two cannot be told apart line by line; this model
//! keeps what the log CAN tie and nothing more (docs/community/agent/areas/combat.md, "Whose pet it is"):
//!
//! - A twin starts on `<Pet> says, 'My leader is <Other>.'` while `<Pet>` is your live summoned pet.
//!   Your pet stays yours (pet-rules rule 5); the line records a second pet of that name, owned by
//!   `<Other>`.
//! - While both live, a line by that name books on one row, "yours or theirs", never on either.
//! - A death line of that name: one of the two died, the log does not say which. Your claim stays,
//!   and the lines after it book on a second row until a first-person line ties the survivor: your
//!   claim (yours lived) or `My leader is <Other>` (theirs lived, yours died at the death line).
//!   That row then moves to the survivor's. A second death line: both are gone.

use crate::combat::aggregate::{SourceKind, SourceRef};
use crate::combat::state::EngineState;
use eqlog::names::is_summoned_pet_name;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// One of your pets' names that a second live pet, somebody else's, carries too.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Twin {
    /// The pet's name as the leader line spelled it.
    pub display: String,
    /// The other pet's owner, as its leader line named them, and their identity key.
    pub owner: String,
    pub owner_key: String,
    /// When a death line of the name said one of the two died; `None` while both live.
    pub one_died_ts: Option<i64>,
}

/// Your pet names that are twinned right now, by name key.
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct PetTwins {
    by_key: HashMap<String, Twin>,
}

impl PetTwins {
    pub fn get(&self, pet_key: &str) -> Option<&Twin> {
        self.by_key.get(pet_key)
    }

    pub fn is_twinned(&self, pet_key: &str) -> bool {
        self.by_key.contains_key(pet_key)
    }

    /// The row a line by a twinned name books on, or `None` when the name is not twinned.
    pub fn source(&self, pet_key: &str) -> Option<SourceRef> {
        self.get(pet_key).map(|t| twin_source(pet_key, t))
    }

    /// The twin ends (both gone, a pet past the cap, the survivor tied); what it was.
    pub fn end(&mut self, pet_key: &str) -> Option<Twin> {
        self.by_key.remove(pet_key)
    }
}

/// The row id and label of a twinned name: one row while both live, a second once one has died.
fn twin_source(pet_key: &str, t: &Twin) -> SourceRef {
    let (tag, note) = match t.one_died_ts {
        None => ("twin", ""),
        Some(_) => ("twinleft", " (one died)"),
    };
    SourceRef {
        id: format!("{tag}:{}:{pet_key}", t.owner_key),
        name: format!("Pet ({}) - yours or {}'s{note}", t.display, t.owner),
        kind: SourceKind::Other,
    }
}

/// What a leader line naming somebody else does to a name that is your live pet.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LeaderVerdict {
    /// Refused as before: the line binds nothing (a charmed pet, or a third owner).
    Refused,
    /// A twin is recorded (or was already): the line binds nothing either.
    Twinned,
    /// One of the two had died, and this line shows the survivor is theirs: your pet is retired at
    /// the death line's time and the line binds the name to them. The caller moves the one-died
    /// row to their row from that time and ends the twin (`settle_left_row`).
    Theirs { died_ts: i64 },
}

/// `<Pet> says, 'My leader is <Owner>.'` while `<Pet>` is your live pet.
pub(crate) fn leader_names_another(
    st: &mut EngineState,
    pet: &str,
    pet_key: &str,
    owner: &str,
    ts: i64,
) -> LeaderVerdict {
    // Only a summoned pet's name comes round; a charmed mob's leader line stays refused.
    if !is_summoned_pet_name(pet_key) || st.charm.ever_charmed(pet_key) {
        return LeaderVerdict::Refused;
    }
    let owner_key = eqlog::names::id_key(owner);
    let Some(t) = st.pet_twins.get(pet_key) else {
        let twin = Twin {
            display: pet.to_string(),
            owner: owner.to_string(),
            owner_key,
            one_died_ts: None,
        };
        st.pet_twins.by_key.insert(pet_key.to_string(), twin);
        st.log_lazy(ts, "pet", "info", || {
            format!("⚡ {pet} named {owner} its leader while yours is alive - two pets named {pet}, their lines credited to neither")
        });
        return LeaderVerdict::Twinned;
    };
    if t.owner_key != owner_key {
        return LeaderVerdict::Refused;
    }
    let Some(died_ts) = t.one_died_ts else {
        return LeaderVerdict::Twinned;
    };
    // The one that died was yours: retired as of its death line.
    st.world.death(pet, died_ts, None);
    st.drain_retirements();
    st.pet_names.remove(pet_key);
    st.charm.release(pet_key);
    st.log_lazy(ts, "pet", "info", || {
        format!(
            "✕ {pet} named {owner} its leader after one {pet} died - yours was the one that died"
        )
    });
    LeaderVerdict::Theirs { died_ts }
}

/// Your claim on a twinned name: if one of the two had died, the survivor is yours, so the twin
/// ends and what the survivor did since the death moves to `mine`. While both live it changes
/// nothing: the claim proves yours is alive, not that theirs is gone.
pub(crate) fn your_claim(st: &mut EngineState, pet_key: &str, mine: &SourceRef) {
    let Some(died_ts) = st.pet_twins.get(pet_key).and_then(|t| t.one_died_ts) else {
        return;
    };
    settle_left_row(st, pet_key, mine, died_ts);
}

/// A death line of a twinned name. `true` when the twin model took it (both lived: one died, which
/// one unknown, and your claim stays); `false` when the engine's own death handling goes on (not
/// twinned, or the second death, after which neither is alive).
pub(crate) fn death(st: &mut EngineState, pet_key: &str, name: &str, ts: i64) -> bool {
    let Some(t) = st.pet_twins.by_key.get_mut(pet_key) else {
        return false;
    };
    if t.one_died_ts.is_some() {
        st.pet_twins.end(pet_key);
        st.log_lazy(ts, "pet", "info", || {
            format!("☠ {name} died - the second of the two, so neither is alive")
        });
        return false;
    }
    t.one_died_ts = Some(ts);
    st.log_lazy(ts, "pet", "info", || {
        format!("☠ one of the two pets named {name} died - the log does not say which; yours is kept until a line says")
    });
    true
}

/// The one-died row, from `since`, moves to the survivor's row, and the twin ends.
pub(crate) fn settle_left_row(st: &mut EngineState, pet_key: &str, to: &SourceRef, since: i64) {
    let Some(from) = st.pet_twins.end(pet_key).map(|t| twin_source(pet_key, &t)) else {
        return;
    };
    st.move_in_closed_stays(&from.id, to, Some(since));
    if st.move_recorded(&from.id, to, i64::MIN) {
        let ts = st.last_activity_ts;
        st.log_lazy(ts, "pet", "info", || {
            format!("➜ {}: the survivor is {}", from.name, to.name)
        });
    }
}
