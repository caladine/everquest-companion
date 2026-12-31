# The game's Alternate Advancement window, in pictures and `/alt list` texts

Evidence for the app's AA table. What was learned from it: [MEASURED.md](../../agent/MEASURED.md), "Alternate advancement". Good for checking a rank count, a timer number, a cost, or the exact
words of a rank. All but the pictures of 2026-12-28 is
from before the Kunark patch of 2026-12-08, which changed some rank counts.

## The owner's window (Warrior, Shaman, Monk, 2026-11-25)

Each shows Title, Cur/Max, Cost and Timer. A long tab takes two pictures.

| Picture | Shows |
| --- | --- |
| `aa-window-general-1`, `-2` | The General tab, Adamant Will to Widened Perception |
| `aa-window-archetype-1`, `-2` | The Archetype tab, Point Blank Fire to Mnemonic Retention |
| `aa-window-class` | The Class tab, 13 rows, Warriors Endurance to Heroic Leap |
| `aa-window-special-1`, `-2` | The Special tab: Banestrike, the class and race reincarnations, Completionist |

The words of one rank on the Special tab, `-current` for the rank held and `-next` for the one after:

| Picture | Current | Next |
| --- | --- | --- |
| `aa-special-warrior-*` | 2 of 3: melee damage taken down 4% | 6%, and an ability (26000): four rounds on everything within 40 feet |
| `aa-special-monk-*` | 2 of 3: dodge up 4% | 6%, and an ability (26024): cures all, heals 50% |
| `aa-special-shaman-*` | 2 of 3: beneficial spells that do not heal cost 6% less mana | 9%, and an ability (26036): sets off all remaining damage over time, if that would kill |
| `aa-special-half-elf-*` | 1 of 3: stat caps and all resists up 3 | 6 |
| `aa-special-iksar-*` | 1 of 3: hit point regeneration 2, base AC 5 | 4 and 10 |
| `aa-special-completionist-current` | 0 of 3: melee damage up 1%; "completing all Class Reincarnations" | none |

## The owner's window after the Kunark patch (Warrior, Monk, Shaman, 2026-12-28)

The character's level is not in the pictures: the log has 24 at 23:14 and 55 at 23:46, a loadout swap between. They were saved from 23:36 on.

File names start with `aa-2026-12-28-`. Each has one ability picked; `-next` is the rank after the one held. The list above the words also
shows the cost of the next rank of every row in view.

| Picture | Held | Rank shown | Cost | Level | Words |
| --- | --- | --- | --- | --- | --- |
| `combat-fury-current` | 5 of 6 | 5 | | 51 | 7% |
| `combat-fury-next` | 5 of 6 | 6 | 9 | 53 | 10% |
| `circular-breathing-next` | 7 of 8 | 8 | 9 | 54 | endurance regeneration 8 |
| `first-aid-next` | 6 of 8 | 7 | 12 | 51 | bind wound to 100% health, a bandage heals 110% more |
| `burst-of-power-next` | 7 of 12 | 8 | 19 | 53 | double attack 9%, extra 2-handed attack 5%, flurry 15% |
| `finishing-blow-next` | 3 of 6 | 4 | 8 | 51 | 100% chance of 400% damage, level 56 and lower, 15% health or less |
| `mental-clarity-next` | 4 of 8 | 5 | 6 | 51 | mana regeneration 5 |
| `healing-boon-next` | 3 of 6 | 4 | 12 | 51 | heal over time exceptional 12% |
| `healing-gift-next` | 3 of 6 | 4 | 8 | 52 | instant heal exceptional 12% |
| `rabid-bear-next-1`, `-2` | 1 of 4 | 2 | 6 | 53 | the words in two parts: refresh 32 minutes, reuse 4 minutes shorter, Feral Bite I 285 damage |
| `virulent-paralysis-next` | 1 of 3 | 2 | 5 | 53 | root up to 1 minute 36 seconds, resist modifier 20, refresh 2 minutes |

## the second player's window (Ranger, Wizard, Magician, 2026-12-01)

File names start with `malkil-rng-wiz-mag-2026-12-01-`. Every row is written out in `malkil-rng-wiz-mag-2026-12-01.txt`.

| Picture | Shows |
| --- | --- |
| `general-1`, `-2` | The General tab |
| `archetype-1`, `-2` | The Archetype tab (source of the Ranger's list in `shared/aaArchetypeClasses.ts`) |
| `class` | The Class tab, 14 rows (cited in `shared/aaOfficial.ts`) |
| `class-turn-summoned` | The same with Turn Summoned picked: 1 of 1, ability 559, 5 minutes, 400 damage, level 45 |
| `special-1`, `-2` | The Special tab |

The words of one rank, `special-<name>-current` and `special-<name>-next`:

| Name | Current | Next |
| --- | --- | --- |
| `banestrike` | 2 of 4: melee, damage and healing up 4% | 7% |
| `bard` | no picture | 2 of 3: movement speed up 6% |
| `beastlord` | 2 of 3: the pet's attack delay down 6% | 9%, and an ability (26056): the pet procs 100% more for 30 seconds |
| `druid` | 1 of 3: cast time of all spells down 2% | 4% |
| `magician` | 2 of 3: pet damage up 6% | 9%, and an ability (26048): the pet fully restored and cured |
| `paladin` | 1 of 3: instant heals you receive up 3% | 6% |
| `ranger` | 3 of 3: chance to hit up 9%, and an ability (26012): doubles it and always strikes through | no picture, the last rank |
| `wizard` | 2 of 3: direct damage spells cost 4% less mana | 6%, and an ability (26044): twincast the next 2 |
| `erudite` | 2 of 3: mana regeneration 4 | 6 |
| `froglok` | 1 of 3: jump 10%, hit point regeneration 1 | 20% and 2 |
| `iksar` | 1 of 3: hit point regeneration 2, base AC 5 | 4 and 10 |

## The `/alt list` texts (2026-11-25)

The list prints a name, a description and a cost for each ability, and no owned rank.

| File | Holds |
| --- | --- |
| `alt-list-2026-11-25.txt` | One list of the owner's Warrior, Shaman, Monk, 118 abilities, without the log's time stamps |
| `alt-list-runs-by-class-2026-11-25.txt` | Lists with Warrior, Monk and each other class in turn, as logged |
| `alt-list-runs-fresh-character-2026-11-25.txt` | Lists of a new character as Wizard Magician, Enchanter Wizard, Enchanter Warrior and Enchanter Monk, as logged |

The two sets of runs say which class has which Archetype ability (`shared/aaArchetypeClasses.ts`).
