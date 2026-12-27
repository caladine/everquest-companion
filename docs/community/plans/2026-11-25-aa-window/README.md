# The game's Alternate Advancement window, in pictures and `/alt list` texts

Evidence for the app's AA table. What was learned from it: [MEASURED.md](../../agent/MEASURED.md), "Alternate advancement". Good for checking a rank count, a timer number, a cost, or the exact
words of a rank. All of it is from before the Kunark patch of 2026-12-08, which changed some rank counts.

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
