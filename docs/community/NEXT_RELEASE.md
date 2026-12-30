# Lines for the next release

What players should read about work merged after 0.1.91. The release skill (step 1.4) uses these lines, then empties the list.
Rewrite them for players then. Keep the thanks.

- Combat: every bar with damage over time now says how many ticks landed, like "6 ticks · 39dmg each", in the Combat tab and the overlay. A spell that also hits when it lands says those hits after the ticks. Thanks to Sillis and Malkil.
- Combat: in "Damage by mob", mobs with the same name share one row, like "a goblin slavedriver x4". The log never says which of them was hit, so the old split between them was a guess. The number counts only the mobs the fight can prove, so it can be low after a lull of 20 seconds, and a row shows no number when it proves one.
- Combat: your damage over time keeps counting as yours while you are charmed or feared, when the same spell of yours ticked on that mob in the 13 seconds before.
- Linux on X11: an overlay no longer shows as "DPS Overlay" in the taskbar. On native Wayland it still can.
- Spell sets: the suggested Buffs no longer offer Scale of Wolf or Spirit of Scale, which drop as soon as you attack or cast. They are under "left out" with that reason, and a shaman from 22 to 35 gets Spirit of Wolf instead. Thanks to LeBigNasty.
- Spell sets: the suggested Combat set now has a gem for a short weapon proc buff, like Spirit of the Puma. It comes before a second nuke or area spell. An area spell gives up its gem only when there is no other to give, and "left out" says so. Thanks to LeBigNasty.
- Spell sets: your pet summon takes a Combat gem only when one is left over. Otherwise it is under "left out", and it is now first in the Pet set. A class with a pet and no pet buff has a Pet set too. A spell you put in place of the pet in Combat is no longer used when the pet has no gem.
- Spell sets: Combat's "left out" also names the best cure of each kind that has no gem, so you can swap it in.
- Spell sets: a level 40 shaman's pet summon is in the lists again.
