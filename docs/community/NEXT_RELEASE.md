# Lines for the next release

What players should read about work merged after 0.1.91. The release skill (step 1.4) uses these lines, then empties the list.
Rewrite them for players then. Keep the thanks.

- Combat: every bar with damage over time now says how many ticks landed, like "6 ticks · 39dmg each", in the Combat tab and the overlay. A spell that also hits when it lands says those hits after the ticks. Thanks to Sillis and Malkil.
- Combat: in "Damage by mob", mobs with the same name share one row, like "a goblin slavedriver x4". The log never says which of them was hit, so the old split between them was a guess. The number counts only the mobs the fight can prove, so it can be low after a lull of 20 seconds, and a row shows no number when it proves one.
- Combat: your damage over time keeps counting as yours while you are charmed or feared, when the same spell of yours ticked on that mob in the 13 seconds before.
- Overlays: each overlay in the title bar's Overlay menu and on the Overlays page now has its own lock button, and says "Locked" when it is locked. "Unlock all overlays" is new there too. Use them when a locked overlay's own lock button does not answer. Thanks to rookie6256.
- Linux: the lock button on a locked overlay now also works when the desktop or a Wayland window is behind the overlay. Before, it only worked over some windows. A click anywhere else on the overlay still goes to the game. The buttons on a locked overlay hide again when the mouse rests for 2 seconds: move it to see them again. If the app runs on native Wayland, nothing changes. Thanks to rookie6256.
- Linux on X11: an overlay no longer shows as "DPS Overlay" in the taskbar. On native Wayland it still can.
- Tradeskills: about 100 recipes that showed no materials now list them, nearly all of them Alchemy. 42 recipes, many of them the same ones, now show their trivial. 36 Alchemy distillates now say one combine makes 5.
- Tradeskills: a recipe that takes any of several items says so. The three Unfired Poison Vials list the skins that work and count all the ones you hold together. Noodles asks for an egg of any kind.
- XP overlay: each mote and fragment row now shows how many you looted in a column headed "Total", beside the drops per hour, for Session, Zone, Run and every other choice. Potency and coin show their totals there too. Thanks to LeBigNasty.
- Spell sets: the suggested Buffs no longer offer Scale of Wolf or Spirit of Scale, which drop as soon as you attack or cast. They are under "left out" with that reason, and a shaman from 22 to 35 gets Spirit of Wolf instead. Thanks to LeBigNasty.
- Spell sets: the suggested Combat set now has a gem for a short weapon proc buff, like Spirit of the Puma. It comes before a second nuke or area spell. An area spell gives up its gem only when there is no other to give, and "left out" says so. Thanks to LeBigNasty.
- Spell sets: your pet summon takes a Combat gem only when one is left over. Otherwise it is under "left out", and it is now first in the Pet set. A class with a pet and no pet buff has a Pet set too. A spell you put in place of the pet in Combat is no longer used when the pet has no gem.
- Spell sets: Combat's "left out" also names the best cure of each kind that has no gem, so you can swap it in.
- Spell sets: a level 40 shaman's pet summon is in the lists again.
- Spell sets: "Next motes" now puts the best real gain for its cost first and says it in real numbers, like "Talisman of Kragg +11 HP". A gain of 1 point comes after every bigger one, however cheap it is. A buff counts every stat your classes use, and damage, weapon procs, healing, buffs and debuffs each have their own list.
- Best in slot: the Resists stat on the tier board now has a Split button on it, so fire, cold, magic, disease and poison can each have their own tier. "Join resists" under the board puts them back together. Click any stat for its options, such as a cap. Thanks to Surfn1080 and rkm262.
