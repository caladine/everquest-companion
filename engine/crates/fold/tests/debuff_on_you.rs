//! The `debuffed` module: detrimental spells landing on you, for the debuff-on-you alert (queue item
//! 7, U2). Real lines: `tests/fixtures/death-recap.log` 31-32 (a tree snake's Weak Poison, then
//! `You have been poisoned.`), `p3-pet-upgraded-buff-bound.log` 1907 (`You feel drowsy.`),
//! `dc-sebilis-guard-kills.log` 296 (`Your feet adhere to the ground.`), and the Malaise and
//! Ensnare landings of the 2026-07-19 and 2026-08-01 fixtures. `You slow down.` is the spell file's
//! own sentence (the Deeds' and Rejuvenation's landing, Selo's wear-off), as `selo_fade.rs` uses it:
//! no log we hold prints it.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::debuffed::{DebuffedModule, Landing};
use fold::spell_facts::SpellFacts;
use fold::EqModule;

fn fold(lines: &[&str]) -> DebuffedModule {
    let mut m = DebuffedModule::new(SpellFacts::project(&eqlog::spelldb::shared()));
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Valtari".to_string()),
    );
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            m.on_event(&Event::from_json(ev.finish()).unwrap(), true);
        }
    }
    m
}

fn only(m: &DebuffedModule) -> Landing {
    assert_eq!(m.landings().len(), 1, "{:?}", m.landings());
    m.landings()[0].clone()
}

#[test]
fn a_poison_family_names_its_cure_not_one_spell() {
    let m = fold(&[
        "[Fri Oct 23 18:35:46 2026] a tree snake hit you for 6 points of poison damage by Weak Poison.",
        "[Fri Oct 23 18:35:46 2026] You have been poisoned.",
    ]);
    let l = only(&m);
    assert_eq!(l.message, "You have been poisoned.");
    assert_eq!(l.spell, None, "sixteen spells print it");
    assert!(l.candidates.len() > 1 && l.candidates.iter().any(|c| c == "Weak Poison"));
    assert_eq!(l.cures, vec!["poison"]);
    assert!(
        !l.cure_unsure,
        "every poison of the family hangs a poison counter"
    );
    assert_eq!(l.duration_ms, 222_000, "the longest of them, Deadly Poison");
}

#[test]
fn a_slow_is_a_slow_and_a_disease() {
    let l = only(&fold(&["[Sun Jul 19 21:12:18 2026] You feel drowsy."]));
    assert!(
        l.candidates.iter().any(|c| c == "Drowsy")
            && l.candidates.iter().any(|c| c == "Walking Sleep")
    );
    assert_eq!(
        (l.cures, l.effects),
        (vec!["disease".to_string()], vec!["slow".to_string()])
    );
}

#[test]
fn a_root_has_no_cure_counter() {
    let l = only(&fold(&[
        "[Sun Nov 29 20:24:23 2026] Your feet adhere to the ground.",
    ]));
    assert!(l.cures.is_empty() && !l.cure_unsure, "{l:?}");
    // Instill shares the sentence and states no effect; the five roots do.
    assert_eq!(l.effects, vec!["root"]);
}

#[test]
fn a_snare_and_a_resist_debuff_are_kept() {
    let m = fold(&[
        "[Sun Jul 19 19:41:55 2026] You feel somewhat vulnerable.",
        "[Sat Aug 01 19:52:03 2026] You are ensnared.",
    ]);
    let got: Vec<_> = m
        .landings()
        .iter()
        .map(|l| (l.message.as_str(), l.effects.clone()))
        .collect();
    assert_eq!(
        got,
        vec![
            ("You feel somewhat vulnerable.", vec![]),
            ("You are ensnared.", vec!["snare".to_string()]),
        ]
    );
}

/// A buff on you is not a debuff, and a sentence a buff also prints is not kept: `You slow down.`
/// is Rejuvenation's landing as well as the Deeds'.
#[test]
fn a_buff_or_a_shared_sentence_is_not_a_debuff() {
    let m = fold(&[
        "[Sun Jul 19 21:06:24 2026] Your feet move faster.",
        "[Sun Jul 19 21:06:40 2026] You slow down.",
    ]);
    assert!(m.landings().is_empty(), "{:?}", m.landings());
}

#[test]
fn keeps_the_last_few_oldest_first() {
    let lines: Vec<String> = (0..12)
        .map(|i| format!("[Sun Jul 19 21:12:{:02} 2026] You feel drowsy.", 10 + i))
        .collect();
    let refs: Vec<&str> = lines.iter().map(String::as_str).collect();
    let m = fold(&refs);
    assert_eq!(m.landings().len(), fold::modules::debuffed::KEEP);
    assert!(m.landings().windows(2).all(|w| w[0].seq < w[1].seq));
}
