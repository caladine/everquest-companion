# Bzzazzt's loot: the wiki edit (2026-12-21, fork #46)

Status: wiki edited 2026-12-21 18:39 UTC by the owner (revision 216270, "Remove items this mob does not drop"; the
page before was revision 85401 of 2025-05-20), validated the same day: the live page matches the text handed over
exactly, the five items gone. Waiting on the next wiki delta, which takes the new list into `mobs.json` and off the
Plane of Sky Targets tab; then the check under "After the edit". Nothing in the app changes by hand. Then close fork #46 after the release that carries it (community-release skill, step 6; the
reporter was already told the wiki needs the fix first).

## Why

The evidence is in MEASURED.md, "Bzzazzt's loot on EQL". In short: every class-test item the owner ever looted came off
Bazzt Zzzt (the queen) or a Reward Chest, never off a Bzzazzt (36 deaths in his logs); two players in General said
"only queen". Bazzt Zzzt's own page already lists all of them, so only Bzzazzt's page changes.

## The edit

Edit link: https://eqlwiki.com/index.php?title=Bzzazzt&action=edit

In `| known_loot =`, delete these five lines (as they stand in the page cached 2026-12-20; they are not next to each
other in the page):

```
</li><li> {{:Bixie Sword Blade}}             <span class='drare'>(Rare)</span> <span class='ddb'>[Overall: 19.0%]</span>
</li><li> {{:Box of Winds}}                  <span class='drare'>(Rare)</span> <span class='ddb'>[Overall: 19.0%]</span>
</li><li> {{:Large Diamond}}                 <span class='drare'>(Rare)</span> <span class='ddb'>[Overall: 19.0%]</span>
</li><li> {{:Silken Wrap}}                   <span class='drare'>(Rare)</span> <span class='ddb'>[Overall: 19.0%]</span>
</li><li> {{:Wind Tablet}}                   <span class='drare'>(Rare)</span> <span class='ddb'>[Overall: 19.0%]</span>
```

Edit summary to use: `Class test items drop from Bazzt Zzzt (the queen), not Bzzazzt`.

## Owner's call (decide while editing; none blocks the five above)

1. **Acidic Venom, Ganoric Poison, Glowing Sapphire** (Druid, Enchanter, Cleric test items). Never looted by the owner
   from anything, so his log can't say. Their own item pages list all five Island 6 wasps. Leave them, or remove them
   if you know they are queen-only too.
2. **Whitened Treant Fists, Bracelet of Exertion.** Random Plane of Sky drops off about 15 mobs, the other Island 6
   wasps among them; never off a Bzzazzt in the owner's log, but he looted only 9 of the 36. Leaving them is the safe
   choice.
3. **Dull Dragon Scale "(x8, key loot) (Always)".** Never looted by the owner from any mob. If you know it no longer
   drops on EQL, remove it or drop the "(Always)".
4. **Add what was seen.** The owner looted Wind Runes (Caza, Geza, Heda, Izah, Meda, Ozah) and Motes of Infinitesimal
   Potential from Bzzazzt corpses. Optional; the Wind Runes are a random drop off any Plane of Sky mob.

## After the edit

The next wiki delta (the `wiki-delta` skill) picks the page up by its revision; check that `mobs.json`'s Bzzazzt record
no longer lists the removed items and that the Plane of Sky tab's Targets no longer shows Bzzazzt for them.
