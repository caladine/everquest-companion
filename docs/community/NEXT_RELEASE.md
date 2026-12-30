# Lines for the next release

What players should read about work merged after 0.1.91. The release skill (step 1.4) uses these lines, then empties the list.
Rewrite them for players then. Keep the thanks.

- Combat: every bar with damage over time now says how many ticks landed, like "6 ticks · 39dmg each", in the Combat tab and the overlay. A spell that also hits when it lands says those hits after the ticks. Thanks to Sillis and Malkil.
- Combat: in "Damage by mob", mobs with the same name share one row, like "a goblin slavedriver x4". The log never says which of them was hit, so the old split between them was a guess. The number counts only the mobs the fight can prove, so it can be low after a lull of 20 seconds, and a row shows no number when it proves one.
- Combat: your damage over time keeps counting as yours while you are charmed or feared, when the same spell of yours ticked on that mob in the 13 seconds before.
- Linux on X11: an overlay no longer shows as "DPS Overlay" in the taskbar. On native Wayland it still can.
- Tradeskills: about 100 recipes that showed no materials now list them, nearly all of them Alchemy. 42 recipes, many of them the same ones, now show their trivial. 36 Alchemy distillates now say one combine makes 5.
- Tradeskills: a recipe that takes any of several items says so. The three Unfired Poison Vials list the skins that work and count all the ones you hold together. Noodles asks for an egg of any kind.
- XP overlay: each mote and fragment row now shows how many you looted in a column headed "Total", beside the drops per hour, for Session, Zone, Run and every other choice. Potency and coin show their totals there too. Thanks to LeBigNasty.
- Spell sets: the suggested Buffs no longer offer Scale of Wolf or Spirit of Scale, which drop as soon as you attack or cast. They are under "left out" with that reason, and a shaman from 22 to 35 gets Spirit of Wolf instead. Thanks to LeBigNasty.
- Spell sets: "Next motes" now puts the upgrade that gives you the most first and says it in real numbers, like "Talisman of Kragg +11 HP". A gain of 1 point comes after every bigger one, however cheap it is. A buff counts every stat your classes use, and damage, weapon procs, healing, buffs and debuffs each have their own list.
- Spell sets: the suggested Combat set now has a gem for a short weapon proc buff, like Spirit of the Puma. When the set is full it takes the gem of an area damage spell, and "left out" says which one. Thanks to LeBigNasty.
