//! The named-skill lanes `melee_skill` (src/parse/combat.rs) gives a weapon verb (AGENTS.md, JOS-81
//! Smite and JOS-92 Ranged). The lines are the owner's and his groups' (fixtures named per line).
use eqlog::event::Ev;
use eqlog::parse::combat::melee_skill;
use eqlog::{Clock, Parser, Tz};
use serde_json::Value;

fn parse(raw: &str) -> Value {
    let p = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Primitive".to_string()),
    );
    let mut ev = Ev::new();
    assert!(p.parse_event(raw, 0, &mut ev), "{raw}");
    serde_json::from_str(&ev.finish().to_string()).expect("JSON")
}

/// `smite` is a paladin SKILL (it ticks `You have become better at Smite!` under its own name, as
/// Kick and Bash do and no weapon verb does), so a swing gets a `Smite` lane in the melee category.
/// The SPELL named Smite shares the name and comes in on the `by <Spell>` path in the spell
/// category: the two lanes are told apart by category, never merged into one (the fold half is
/// `fold/tests/smite_lanes.rs`).
#[test]
fn a_smite_swing_is_the_smite_skill_lane_and_the_smite_spell_stays_a_spell() {
    // tests/fixtures/aoe-proc-lightning.log
    let swing = parse(
        "[Sat Dec 05 00:12:19 2026] You smite a squallsurge seahorse for 50 points of damage.",
    );
    assert_eq!(swing["kind"], "damage", "{swing}");
    assert_eq!(swing["verb"], "smite", "{swing}");
    assert_eq!(swing["skill"], "Smite", "{swing}");
    assert_eq!(swing["category"], "melee", "{swing}");
    let miss =
        parse("[Sat Dec 05 00:12:00 2026] You try to smite a squallsurge seahorse, but miss!");
    assert_eq!(miss["kind"], "miss", "{miss}");
    assert_eq!(miss["verb"], "smite", "{miss}");

    // tests/fixtures/w25-per-mob-miss-ghosts.log
    let spell = parse(
        "[Sun Aug 02 16:51:54 2026] You hit a deadly black widow for 263 points of magic damage by Smite. (Critical)",
    );
    assert_eq!(spell["kind"], "damage", "{spell}");
    assert_eq!(spell["skill"], "Smite", "{spell}");
    assert_eq!(spell["category"], "spell", "{spell}");
    assert!(
        spell.get("verb").is_none(),
        "a spell names no weapon verb: {spell}"
    );
}

/// `shoot` is fired from the ranged slot, not the hands (it ticks under Archery): its own `Ranged`
/// lane, landed or avoided, and the verb is the whole discriminator.
#[test]
fn a_shot_is_the_ranged_lane_landed_or_avoided() {
    // tests/fixtures/w57-ranged-lane.log and w58-ranged-critical.log
    for raw in [
        "[Mon Aug 03 16:07:02 2026] Sinzar shoots a wanderer for 15 points of damage.",
        "[Fri Aug 07 16:09:52 2026] Brakk shoots a gloomwater mermaid for 60 points of damage. (Critical)",
    ] {
        let ev = parse(raw);
        assert_eq!(ev["kind"], "damage", "{ev}");
        assert_eq!(ev["verb"], "shoot", "{ev}");
        assert_eq!(ev["skill"], "Ranged", "{ev}");
        assert_eq!(ev["category"], "melee", "{ev}");
    }
    let dodged = parse(
        "[Mon Aug 03 16:07:05 2026] Sinzar tries to shoot a wanderer, but a wanderer dodges!",
    );
    assert_eq!(dodged["kind"], "miss", "{dodged}");
    assert_eq!(dodged["verb"], "shoot", "{dodged}");
    assert_eq!(melee_skill("shoot"), "Ranged");

    // A hand swing in the same window stays the weapon lane.
    let slash =
        parse("[Mon Aug 03 16:06:54 2026] You slash Commander Yarik for 96 points of damage.");
    assert_eq!(slash["skill"], "Melee", "{slash}");
}

/// The table is over named skills: each one-word skill keeps its lane, every other weapon verb is
/// the one weapon lane.
#[test]
fn only_named_skills_leave_the_weapon_lane() {
    for (verb, lane) in [
        ("smite", "Smite"),
        ("smites", "Smite"),
        ("Shoots", "Ranged"),
        ("backstab", "Backstab"),
        ("bash", "Bash"),
        ("kick", "Kick"),
        ("cleave", "Cleave"),
        ("strike", "Strike"),
        ("frenzy", "Frenzy"),
        ("flurry", "Flurry"),
        ("slash", "Melee"),
        ("smash", "Melee"),
        ("crush", "Melee"),
        ("pierce", "Melee"),
    ] {
        assert_eq!(melee_skill(verb), lane, "{verb}");
    }
}
