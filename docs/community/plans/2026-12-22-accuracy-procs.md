# Accuracy and procs in the weapon scores (deferred)

Status: **deferred by the owner, 2026-12-22** ("Let's just keep it in our refs for now and revisit it
later"). Nothing built. Read this before adding Accuracy or proc value to any score.

## The ask

Owner, 2026-12-22, on Celestial Fists against dual Wu's: "Everything should go into our calculations.
For instance can't put a proc on fists and bare hands mean I lose the procs on Wu (unsure how much that
really contributes to overall dps and healing)... But, they've basically proven CF beat dual Wu because
of the damage ratio increase."

## What the scores do today

- Weapon picks are damage and delay (`shared/planner/meleeModel.ts`, `tierWeights.ts`,
  `bisHandsWeapon.ts`); Accuracy is shown on the item only (`itemUpgrade.ts weaponAccuracy`), never
  scored; no proc is scored for the player. (Best in slot on the Pet Den does count procs.)
- An empty hand swings Celestial Fists (`handsWeapon.ts`) with no proc and no worn effect.

## Facts and owner assumptions

1. Every weapon's Accuracy is the same at the same tier, 2.5% a tier (27.5% at +11); the owner: "All
   weapons level accuracy the same, the gloves to my knowledge are the only exception to a non weapon
   having accuracy." So Accuracy never separates two weapons of one tier: it matters only across tiers
   and for the fists.
2. Owner's working assumption: Celestial Fists' Accuracy counts because "they are designed to be a
   weapon in hands slot"; a weapon worn in an Any slot (Blood's Unity) gives none, since "weapons in any
   slot are not designed to be weapons".
3. Unknown: whether the fists' Accuracy adds to each held weapon's (the reddit tester's reading; the
   commenters dispute it), and whether a bare hand swinging the fists gets it once or twice.
4. Proc share, one data point: a Discord player's Bo +11 run, procs 16.1k of 326.0k, 4.9%
   (`research/2026-12-22-community-data/README.md` section 2).
5. Online (2026-12-22): only the wiki's "Weapon accuracy is increased 2.5% per Tier"; nothing on
   stacking, empty hands or Any slots.

## The tests that would settle it (the owner's log, as the Pawbusting Gloves test of 2026-12-12)

- Dual Wu's with and without the fists in Hands, same mob, miss rate each (does the fists' Accuracy
  stack?).
- Bare hands with the fists against a +N weapon of the same tier as the fists (once or twice?).
- A weapon in an Any slot on and off (does it give Accuracy?).
- A proc weapon's proc damage and heals as a share of the whole parse, per class mix.

## Data kept for it (2026-12-22)

- Every fight's summary now carries your swing record (`SegmentSummary.own`: swings, hits, crits, miss, dodge,
  parry, riposte, block; `combat/owntally.rs`), archived fights included. A plain miss is what Accuracy works
  against; join fights to gear by time to compare weapons and the fists. Both hands are counted together.

## When revisited

Decide how much miss rate an Accuracy percent buys (one log test gives a slope), and a proc's worth as
DPS (its rate, damage and the hand that carries it), then score both in `meleeModel` and the Best in slot
cell, so a bare hand loses the held weapon's proc and Accuracy against the fists' ratio.
