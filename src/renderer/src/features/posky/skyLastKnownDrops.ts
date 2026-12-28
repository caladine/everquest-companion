// skyLastKnownDrops.ts: the loot of a Plane of Sky boss whose wiki page lists none any more.
//
// On 2026-12-27 an edit to the wiki's Protector of Sky page left its loot list empty (revision
// 224575), while the item pages still name the boss as their dropper. The Plane of Sky tab reads
// the mob page's list, so the boss vanished as a kill target and two tests named no boss at all.
//
// A FALLBACK, NEVER AN ADDITION: a list here is read only while the catalog row has no drops of its
// own (`skyDropsOf`). The day the page lists loot again, that list wins and the entry here can go.
// The scraped files stay as scraped (the reason is in skyMobIslands.ts).

import type { MobEntry } from '@shared/types'

/** Wiki page -> the last loot list it stated. */
export const SKY_LAST_KNOWN_DROPS: Readonly<Record<string, readonly string[]>> = {
  // Revision 210505, the list the app carried through 0.1.88.
  'Protector of Sky': [
    "Augmentor's Gem",
    'Azarack Skin',
    'Azarack Blood',
    'Black Face Paint',
    'Darkstone Emerald',
    'Drake Fang',
    'Ebon Shard',
    'Ethereal Sapphire',
    'Finely Woven Gold Mesh',
    'Gem of Invigoration',
    'Key of Misfortune',
    'Sky Emerald',
    'Small Ruby',
    'Songbird Statuette',
    'Sphinx Eye Opal',
    'Ysgaril Root',
    'Broken Mirror'
  ]
}

/** What a Sky mob drops: its own page's list, or the last known one while the page lists nothing. */
export function skyDropsOf(m: Pick<MobEntry, 'page' | 'drops'>): readonly string[] {
  if (m.drops && m.drops.length > 0) return m.drops
  return SKY_LAST_KNOWN_DROPS[m.page] ?? []
}
