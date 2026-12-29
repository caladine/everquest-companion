# Lines for the next release

What players should read about work merged after 0.1.89. The release skill (step 1.4) uses these lines, then empties the list.
Rewrite them for players then. Keep the thanks.

- Leveling: a reincarnation in the picked range is now called that, not a class swap.
- Wiki Gaps, All characters: a turn-in another of your characters made says whose it was.
- Best in slot keeps a stat cap of 510 you typed, also after a reincarnation.
- Resist labels: when only a few casts have a known level, the full count stays beside them.
- The Quests overlay remembers which quests you folded when you switch character.
- Timers: a list that stops at 60 clocks from other zones says that more may be running.
- Factions: a standing is no longer called exact when part of your archived log's faction lines is missing.
- Combat timeline: a time no longer reads 0:60.
- Wurm Egg has its icon.
- The smallest cursor ring keeps the thickness you picked.
- If the main window crashes twice in a minute, the app now tells you that alert sounds are off and offers Reload. Before, it stayed blank and
  silent.
- The Alerts tab no longer says a working Windows voice is "not set up" when Windows is slow to list its voices.
- Best in slot: a worn item with its Amplification slot filled scores the same as the worn item and as the pick.
- The smallest overlays: A- / A+ stay whole, and nothing covers Lock and Close.
- Cartographer: one Light / Dark choice, "Map background in game". The second one, under the map, only changed the background and showed black lines on black.
- Best in slot: an exaltation from another item in what you wear is no longer counted when items are compared, since you can move it. The card says
  what is left out.
- Cartographer: names spread out better in busy towns, on longer and more slanted lines, so far fewer lie on each other. The biggest towns still have some.
- Cartographer: merchants now start off on town maps and stay on everywhere else. To turn them on, pick Towns under "Applies to" and switch Merchants on.
  If you had already chosen what goes on your maps, your choice stays as it was.
- Cartographer: press Regenerate maps to get the new maps in game.
- Leveling guide: gold and motes are counted at the level your log shows, also after a loadout swap; before, play on another loadout could sit at the wrong level. The Developer's route is counted again the same way. After a swap, type /who.
- Best in slot, Gear and Pet Den: the cards keep their number of columns when you turn on Keep higher ranks, move the slider or filter. Only the
  window's width changes it.
- Gear hover and Character tab: the 12 AC of a socketed Salvaged Golem Plating now counts.
- Gear hover and Character tab: from +3, an item whose stats already show its worn effect (Ragebringer's 40 ATK) no longer counts it twice.
- Best in slot: a worn item whose own worn exaltation was taken out is scored without that effect as the pick too, and the card says so.
- Best in slot: when a hand is left empty for Celestial Fists, the hover compares with the fists. Before, it compared with nothing and showed a loss.
- Best in slot: Celestial Fists show their damage, delay and ratio in the Hands slot.
- Best in slot: a weapon's ratio is shown as the game shows it, then what it counts as with the damage bonus or in the off hand.
- Best in slot and Gear: Ambidexterity rank 2 gives the off hand 20% of the damage bonus.
- Best in slot: when a hand is left empty although the weapon you wear is better today, the card says so and why. Turn on Keep higher ranks to count
  what you wear at its own rank.
- Maps opens on the sub tab you left it on, for example the Cartographer. So do Alt. Adv., Plane of Sky and Macros > Reference.
- Alt. Adv.: many question marks are now real numbers, such as Strikethrough rank 3 (20% for 4 points) and Combat Fury rank 6 (10% for 9 points, from level 53).
- Linux: after an update the overlays stay where you put them. Before, an update could start the app as a Wayland window: the overlays
  landed in the middle of the screen and their places were lost. Thanks to rookie6256 for the report (issue #62).
- Linux: the app file is now `everquest-companion-ce-x86_64.AppImage`, with no version in its name, and updates keep that name. This one
  update still renames your file, so a shortcut to the old name must be made again, once.
- Linux: closing the app with an update waiting installs it and leaves the app closed.
- Linux: the app also starts through XWayland when it was started with `--appimage-extract-and-run`, and comes back after putting a log back.
- Mac: there is now an experimental Mac download on the release page, one file for Apple Silicon and one for Intel. No GitHub account is needed. It is unsigned, so macOS blocks it until you
  choose Open Anyway, and you update it by hand. We have never tried it on a real Mac: please report problems. Steps: https://github.com/kaltinril/everquest-companion/blob/main_community/docs/INSTALL-MAC.md
- Dungeon Crawls: Crawl runs on Overview has a new view, Best for motes. It compares your own finished crawls by motes and fragments per run and per
  hour, for each zone and tier. Pick a grade to count only that one.
- Dungeon Crawls: when a crawl is done, the Crawl runs window and the crawl overlay say what it gave: time, motes, fragments, coin, kill XP, AA, loot and deaths.
- The first start after this update reads your archived logs once more in the background, so older crawls get their motes and older
  fights get the pet damage back. This takes a minute or two.
- Damage meter: a pet's damage no longer disappears from a fight when the pet speaks before the app knows whose it is, for example after /pet back off.
- Damage meter: a group mate's pet no longer gets the damage an older pet with the same name did.
- Loot, Currencies: a Void-Touched Potential you claimed no longer counts as a raid task, so the week can't read 5 of 3.
- Loot, Currencies: the Chardok Royals raid task counts when the third royal dies, not after the first.
- Quests, Wiki guide and Thanks: the wiki credit names the wiki's new license for text written since Dec 24, 2026 (CC BY-NC-SA 4.0). Older text stays CC BY-SA 4.0.
