# Quest data audit (2026-12-02)

What the wiki's quest pages look like, how the rules read them, and what they cannot read. Measured offline on 941 cached pages
(913 quests). Rules in force: [../agent/areas/quest-data.md](../agent/areas/quest-data.md). How to rebuild:
[../agent/DATA_REFRESH.md](../agent/DATA_REFRESH.md), "The quest pack". The counts are of that day; the shapes are what lasts.

## Left

- The wiki problems at the end that are still marked so.
- Rules not written: the limits below. `npx tsx scripts/quest-unresolved.mts` prints today's names our data does not resolve,
  sorted into wiki gap, generic, ambiguous, spell, not an NPC and place. The list of 2026-12-02 (183 items, 93 NPCs, 32 zones,
  8 factions) is not kept here: the script is the source.
- The Eye of Zomm pack has a position for 27 of the 349 quest NPCs whose mob page states none. The pack is gitignored, so using it
  needs a committed extract like `item-where.json`.

## How the pages are written

- 895 of the 913 quests carry the `questTopTable` header. Classes, Quest Giver, Related Zones, Start Zone, Minimum Level and
  Related NPCs are on nearly all; Required Faction on 61; Recommended Level, Starts In, Minimum Faction, Related Quests, Faction,
  Faction Needed on a few each.
- `{{CheckboxList}}` is on 171 pages, and about 30 blocks have no `{{End}}`. Half the lines are at depth 1, most of the rest at 2, a
  few deeper. `:*` and `::*` are used as often as `**` (the armour pages); one page uses `<li>`. 34 pages name their parts by a
  heading or bold line inside the block.
- `You say` is on 783 pages, nearly always exactly `You say, '...'`. NPC lines with a `[keyword]`: 554 pages.
- Bold-only instruction lines are on 593 pages, 416 of them with a hand-in verb. 396 pages quote the game's own
  `You give / You receive` lines. Numbered lists: 19 pages. `;Heading` lines: 16. No Walkthrough section: 82.
- The game's `/loc` line (`Your Location is ...`) is on 24 pages. Wiki positions are (y, x): of 56 quests with a position both on the
  page and on the giver's mob page, 49 agree within 15 units, none in the other order.
- 53 pages are set pages: two parts or more, each named after a different reward (the 42 Velious class pages and 11 others).
  `setParts` in `questTurnIn.ts` finds them from the data, not the title.

A Required Faction row is read as the lowest standing it names: "Amiable or better" is Amiable, "Indifferent at all steps" is
Indifferent, "Amiable or higher, would not give at indifferent" is Amiable. A row that names every standing, or a faction with no
standing, gives no gate. Only 2 of 65 name the faction.

## How a line is read, and why

Each rule came from a page that was read wrong.

| Fault | Rule |
| --- | --- |
| A header cell that lists several NPCs became one NPC | the cell seeds one name per NPC; a step's `npc` is never a list |
| A count carried over from an earlier part | a count belongs to the part that states it; a set page sums its parts |
| An ingredient list read twice (short and long walkthrough) | a later block that only names what one part above named is not read |
| A reward read as a hand-in ("for your reward, a [[X]]", "Turning in [[X]] will result in a reward of [[Y]]") | those words start what comes back |
| A hand-in line read as a faction step | the hand-in verb wins; the standing is the step's `gate` |
| A kill that names nobody | `loot` when it yields something, else `other` |
| `Note:` lines and `OR ...` lines as steps | notes stay in `checklist` only; `OR` lines are `optional` |
| A title that names one item nothing under it yields ("Kill Hayle for the Soul") | the last kill, hand-in or combine under it yields it |
| A list under "Turn the following in to [[NPC]]", or closed by "Hand in all the items" within three lines | one hand-in of the whole list; none when a line of it could not be read or the count does not match |
| A short name ("Juice", "both Tokens") | taken only when one item or NPC of the lines above fits |

## What the pack promises

- `steps` from a checklist mirror the page's lines, and `text` is the page's line. `steps` from a walkthrough are single acts with
  `text` written from the structure; they are not the whole quest, and `stepsPartial` marks a page that states more hand-ins than were read.
- A missing field means the line did not say it in a readable shape, not that the quest lacks it.
- `handIns` are items a page says to hand over. `mentioned` is only a recipe ingredient of a named item. A required item in neither
  has an unknown role.
- An item with no source is mostly something an NPC hands over during the quest (notes, tokens, boxes), not a gap in the data.
- Names are spelled as `quests.json` spells them for that quest, else as the item page's title.

## What the rules cannot read

- A kill line names its first mob only (`Kill [[Fright]], [[Dread]], or [[Terror]]`). A talk keeps its first quoted phrase.
- A closing hand-in sentence more than three lines from its list ("Hand the four Runes in and receive a Clay Bracelet").
- Drop sources inside a clause ("Kill Broon, who drops Broon's Eye", "(drops Envy & Woe)").
- A gate's faction when the line links none. A price on a vendor row, or a drop rate: the pages have none.
- Whether an item an NPC asks for is handed over or combined first (Bertoxxulous Symbol Quests).
- `quests.json` itself reads every item link of the body as required (`questPage.ts`), so a "See also" link or a kill's faction hits
  can be in it (The Fiery Avenger, Duster Models). It is an engine input and was left alone.

## Faction names

The names on quest steps are folded by `factionSquash`, then by the aliases in `src/shared/quests/questFactionNames.ts`. Each alias has
a committed source: the `(Faction)` suffix, a wiki redirect, or the faction's own page. Left as written because nothing proves them:
Cazic Thule (its redirect goes to the zone), True Spirit in its three spellings, Inhabitants of Firiona Vie, Pirates of Gunthak, Crusaders of
Greenmist, Oracle of Marud, Brood of Di'Zok, Pixie, Goblin, and factions of eras not open yet.

## Size

Bytes of the three files on 2026-12-02, before the AI review added steps:

| Form | questDetails | questItems | questNpcs | Total | gzip |
| --- | --- | --- | --- | --- | --- |
| Committed, with what the loader can derive | 1,443,362 | 934,869 | 311,828 | 2,690,059 | 530,482 |
| Committed, slim | 1,377,332 | 814,946 | 311,828 | 2,504,106 | 478,792 |
| Packed (JSON text) | 818,256 | 305,839 | 113,091 | 1,237,186 | 411,064 |
| Emitted chunk, unpacked | 1,599,684 | 1,075,255 | 359,064 | 3,034,003 | 553,744 |
| Emitted chunk, packed | 855,298 | 320,945 | 119,085 | 1,295,328 | 419,843 |

- The committed files stay name-based and readable, without what the loader derives (a step's order and id, an item's `usedBy`).
  The renderer build ships the packed form (`questPackCodec.ts`, `scripts/vite/questPackPlugin.ts`).
- An emitted chunk is `JSON.parse("...")`, so every quote costs two bytes. That is why tuples gain more there.
- A step whose line is cut at 260 characters keeps its `id` in the file, because the id is the hash of the whole line.
- Today's budget is in `tests/questPackData.test.mts`.

## Wiki content problems

Checked against our cached pages on 2026-12-27: these are still so.

| Page | It says | It should say |
| --- | --- | --- |
| Tarton's Wheel | `'''Faydwer` | `'''Faydwer'''` |
| Rain Caller Quest | `a Mermaid Lock`, `combine in Crate` | `[[Lock of Hair]]`, `[[Crate for Tonics]]` |
| The Torrid Corruptor | `Kill Hayle for the Soul` | `Kill [[Brother Hayle]] ... [[Burning Soul of the Pious]]` |
| Zimel's Blades (SoulFire) | `(requires Amiable)` | the faction the standing is with |
| Necromancer Epic Quest | `Symbol of the Apprentice` with no link | a link to an item page |
| The Fiery Avenger | `Warmly Faction Needed`, and later `Amiable with Deepwater Knights is enough` | one of the two |
| Aviak Chicks | `You must have Amiable faction to complete this quest Completed with indifferent faction` | one of the two |
| Plane of Sky Keys | a bare `{{Delete}}`, then the reason | the reason inside the tag, or no tag (owner) |
| Qeynos Badge Quests, Evil Research, Vkjor's Major Task | a bare `{{Delete}}` | a reason, or no tag if the quest is live (owner). The app lists them with a mark |
| Rat Teeth | `{{delete\|This quest was replaced with ...]]` | `}}` in place of `]]` |
| 2 pages | `Heirophant` | `Hierophant` |
| 4 pages | the giver and a position in one Quest Giver cell | the position on its own row |
| about 30 pages | a checklist block with no `{{End}}` | `{{End}}` after the list |

Not checked again: Monk Sash Quests, Necromancer Skullcap Quests, Scarab Armor Quests and Yelinak's Head Quest state two standings for
one faction (the pack keeps the stricter); Trooper Scale Armor has its ingredient list twice; Groflah Steadirt's quest gives
(-211, -884) and the mob page (-16, 529).
