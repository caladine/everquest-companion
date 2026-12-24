//! What a detrimental spell does to you that a player acts on, read off the catalog's effect lines:
//! the cure counters it hangs on you (`Increase Poison Counter by 9`, `Increase Disease Counters by
//! 9`) and whether it slows your swings, roots you or snares you. The debuff-on-you alert
//! (`modules::debuffed`) names the cure from the counters; a spell with no counter has no cure spell.
//!
//! Read once per row at projection time (`spell_facts.rs`), so the module never parses effect text.

use std::sync::OnceLock;

/// One spell's harm, each flag a stated effect line. All false for a spell that states none.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Harm {
    pub poison: bool,
    pub disease: bool,
    pub curse: bool,
    /// `Decrease Attack Speed by 25%`, `Slows Attack Speed by 55%`.
    pub slow: bool,
    /// `Root`.
    pub root: bool,
    /// `Decrease Movement Speed by 40%`.
    pub snare: bool,
}

/// `Increase Poison Counter by 3`, `Increase Disease Counters by 9`: the counter a cure strips.
fn harm_counter() -> &'static regex::Regex {
    static RE: OnceLock<regex::Regex> = OnceLock::new();
    RE.get_or_init(|| {
        regex::Regex::new(r"(?i)^increase (poison|disease|curse) counters? by\b").unwrap()
    })
}

impl Harm {
    /// Read the effect lines. Only the HEAD of each line counts, as the duration categories read them.
    #[must_use]
    pub fn of(effects: &[String]) -> Self {
        let mut h = Harm::default();
        for e in effects {
            if let Some(m) = harm_counter().captures(e) {
                match m[1].to_ascii_lowercase().as_str() {
                    "poison" => h.poison = true,
                    "disease" => h.disease = true,
                    _ => h.curse = true,
                }
            }
            let lower = e.to_ascii_lowercase();
            if lower.starts_with("decrease attack speed") || lower.starts_with("slows attack speed")
            {
                h.slow = true;
            }
            if lower == "root" || lower.starts_with("root ") {
                h.root = true;
            }
            if lower.starts_with("decrease movement speed") {
                h.snare = true;
            }
        }
        h
    }

    /// The cure counters it hangs on you, in a fixed order: `poison`, `disease`, `curse`.
    #[must_use]
    pub fn cures(&self) -> Vec<&'static str> {
        [
            ("poison", self.poison),
            ("disease", self.disease),
            ("curse", self.curse),
        ]
        .into_iter()
        .filter_map(|(k, on)| on.then_some(k))
        .collect()
    }

    /// What it does besides, in a fixed order: `slow`, `root`, `snare`.
    #[must_use]
    pub fn effects(&self) -> Vec<&'static str> {
        [
            ("slow", self.slow),
            ("root", self.root),
            ("snare", self.snare),
        ]
        .into_iter()
        .filter_map(|(k, on)| on.then_some(k))
        .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::Harm;

    fn of(lines: &[&str]) -> Harm {
        Harm::of(&lines.iter().map(|s| (*s).to_string()).collect::<Vec<_>>())
    }

    /// Effect lines as spells.json states them: Drowsy, Envenomed Breath, Root, Ensnare, Sha's
    /// Vengeance, and a cure (Cure Poison), which is no harm.
    #[test]
    fn reads_the_catalogs_effect_lines() {
        let drowsy = of(&[
            "Decrease Attack Speed by 25%",
            "Increase Disease Counter by 3",
        ]);
        assert_eq!(
            (drowsy.cures(), drowsy.effects()),
            (vec!["disease"], vec!["slow"])
        );
        let breath = of(&[
            "Increase Poison Counter by 3",
            "Decrease Hitpoints by 54 (L1) to 90 (L50) per tick",
        ]);
        assert_eq!(breath.cures(), vec!["poison"]);
        assert_eq!(of(&["Root"]).effects(), vec!["root"]);
        assert_eq!(
            of(&["Decrease Movement Speed by 40%"]).effects(),
            vec!["snare"]
        );
        let sha = of(&[
            "Slows Attack Speed by 55% (L55)",
            "Increase Disease Counters by 9",
        ]);
        assert_eq!(
            (sha.cures(), sha.effects()),
            (vec!["disease"], vec!["slow"])
        );
        assert_eq!(of(&["Decrease Poison Counter by 4"]), Harm::default());
        assert_eq!(of(&["Add Melee Proc: Rooting Strike"]), Harm::default());
    }
}
