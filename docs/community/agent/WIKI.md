# The wiki (eqlwiki.com): reference

What a session needs to know about the EverQuest Legends wiki before scraping it, parsing it, or writing pages for it (the Gaps tab).
Counts carry the date they were measured; check again before relying on an old one. Refreshing the app's copy of the wiki:
`DATA_REFRESH.md`.

## Links

- Site: https://eqlwiki.com/ (pages at the root: `https://eqlwiki.com/Page_Title`, never `/wiki/`; `src/shared/wiki.ts`).
- API: `https://eqlwiki.com/api.php` (MediaWiki). Every scraper calls it through `scripts/sources/wikiApi.ts` or `deltaApi.ts`.
- The wiki's own API documentation: https://eqlwiki.com/API_Documentation (owner: keep it at hand). Opening it by hand is a wiki read:
  ledger line (`../wiki-usage/README.md`).
- The wiki's GitHub repo and data pack: https://github.com/Maergoth/EQL-EOZ (branch `dataset`). Third-party: read as data, nothing from it is
  run. How we use it: `DATA_REFRESH.md`.
- Editing help and the page blueprints: https://eqlwiki.com/Help:Contents (NPC, Merchant, Item and Spell Page Blueprint; drop-frequency table;
  categories; images; editing standards). Template docs: `Template:Namedmobpage`, `Template:MerchantPage`, `Template:Itempage`,
  `Template:Spellpage`.
- The owner edits as **Kaltinril** (`DATA_REFRESH.md`, "Whose edits a delta brought in").

## The API beyond reading pages

Any new use of these from the app is a new network call: the owner's sign-off first (RULES.md rule 15).

- **Editing:** any tool may read, create and edit pages and upload screenshots with a normal wiki account: `action=clientlogin`, or a scoped
  Bot password with `action=login`; then `action=edit` (`createonly=1`, or `nocreate=1` + `baserevid` + `starttimestamp`; `assert=user`,
  `assertuser`, CSRF token, a summary) and `action=upload`. No bot flag to skip review. The app's own page write is Publish to wiki on the Gaps
  tab (`src/main/wikiEdit/`, `../plans/2026-11-29-gaps-publish.md`): new pages, and empty fields of mob pages.
- `action=eqlmetadata` (read-only POST): `titles=` up to about 500; returns `eraRevision` and page info with revisions.
- `eqlplayers` (GET): public character snapshots from User pages that use `Template:Character sheet`; `limit` 1-25 a batch.
- `eqlcharactereffects` (POST): up to 50 item titles; their current public effects.
- Monster spawn locations use the log's order Y, X, Z.

### The drop database: `action=eozobservations`

Private, attributed kill and loot reports in the wiki's own tables (extension EQLClientData). It needs an account with a confirmed email and
the Bot password grant `eozobservations`. Our code: `src/main/dropObs/`; asks: `../requirements/drop-db-submit.md`.

- **Limits:** 100 events and 262,144 bytes a batch, 4,096 bytes an event; 120 new batches an account in any rolling hour
  (`hourlyBatches`; a resend of a stored batch and a refused submit do not count). `operation=status` announces the live limits. Back off on
  `eoz-rate-limit` and `eoz-capacity`.
- **Event fields, only these:** id, kind, observedAt, server, zone, zoneTitle, npc, npcTitle, item, itemTitle, quantity, tier, instance,
  sourceKind, sourceToken, sessionToken, sequence, catalogVersion, characterName (only with the player's consent, and only when status
  lists it in `limits.optionalEventFields`). `*Title` is the canonical page title.
- `kind` is kill (npc, no item, quantity 1, sourceKind `kill-line`) or loot (item, quantity 1-1000, tier 0-10 or left out). `sourceKind` is
  explicit-corpse, explicit-source, recent-kill, encounter-target or unknown (all but unknown need npc). `instance` is normal, raid or unknown.
- **Never change an event already sent.** The same ID with the same payload is a duplicate; with a changed payload it is a conflict and is
  never overwritten; a new ID is a second report. There is no amend or delete, only the wiki's admin can fix rows. So a new field goes
  only on events not yet sent.
- **What rejects an event:** a title holding any of `[]{}<>|#~:` or starting with `.` (`invalid-title`). `clientVersion` is at most 40 characters.
- The wiki never strips a tier: an untitled `X +2` is an entry of its own, so the app sends the base name. City quarters are reported as
  themselves (`East Freeport`, not `Freeport`).
- What we send: loot from corpses, and kills the log credits to the player (own blow or a bound pet's); titles when our data names one page;
  `raid` for a raid boss's instance and `normal` otherwise (owner). The player's backlog goes too. The owner's reports from before December
  2026 stay under `instance: unknown` and raw `X +2` names.
- **Pace: one batch every 30 s, and never over `hourlyBatches` in a rolling hour** (owner: "I don't want to overwhelm his API ... we shouldn't
  burst a bagillion messages in a short time span"). A burst, as Eye of Zomm does it, was built and turned down. The last submit's time is
  saved, so a restart never sends sooner. A lost answer is resent byte for byte under the same batch ID. Measured on the owner's install
  2026-12-05: 117 to 119 batches an hour (gaps of 30.3 to 30.8 s), so 11,700 to 11,900 reports, against a ceiling of 12,000. Every request has
  `maxlag=5`. A higher ceiling is the wiki admin's setting.
- Eye of Zomm (the wiki's own tool) sends live lines only; also explicit-source, recent-kill, encounter-target and unknown loot (stored, not
  public), and hashed session tokens. It also edits pages by itself: it adds the NPC to an item's `dropsfrom` and the item to the NPC's
  `known_loot`.

**Reading it back:** `Special:DropDatabase` and GET `action=eqldrops` (read schema 2). The app reads it on mob pages, behind a switch
(`src/main/wikiDrops.ts`).

- It shows explicit-corpse loot only, normal, raid and unknown apart, server and tier merged. `reportShare` is a share of reported loot, **not a
  chance per kill**; kills feed no public number yet. NPC loot lists show an item from its first report and an observed % after 10 reports
  where no rate is written. A written rate always wins.
- The answer: `{eqldrops: {schemaVersion: 2, metric, denominator, coverage, minimumReports: 1, cacheSeconds: 300, available, snapshot, historyMode,
  cumulativeStatus, rows, totalRows, offset, limit, hasMore}}`; a row is `entryId, zone, zoneTitle, npc, npcTitle, item, itemTitle, instance,
  reports, quantity, contributors, totalReports, reportShare`.
- The `zone`, `npc` and `item` filters are exact on the stored subject: the title when the sender gave one, else the raw name with its first letter
  in upper case (`a gnoll pup` is asked as `A gnoll pup`).
- A public row holds no client, account or version, so it cannot be tied to a tool.

## The API key (from 2026-12-31 17:00 UTC)

From that moment eqlwiki answers HTTP 403, API error `eql-key-required`, to any `api.php` call that is neither signed in nor carries a key in the
`X-EQL-App-Key` header. A signed-in wiki user makes and revokes keys at https://eqlwiki.com/Special:ApiKeys. The wiki forbids a key in a
repository, in an address or in an app people download. Constants: `src/shared/wikiKey.ts`. Audit: `../audits/2026-12-23-wiki-traffic.md`.

- **A key is not the Bot password.** The Bot password signs in (the drop database, Publish to wiki) and can write. A key only says which app
  and account a read comes from. Signed-in sessions keep working without a key.
- **The scripts take the owner's key from the environment variable `EQL_WIKI_API_KEY`** and nowhere else. Set it once as a user variable in
  Windows (Settings, "Edit environment variables for your account"), then open a new terminal, and restart VS Code if the terminal is inside
  it. Never put it in a file in the repo, a command line, a commit, a log or a chat.
- One helper sends it, `scripts/sources/wikiKeyEnv.ts`: to `https://eqlwiki.com/api.php` only, and such a request follows no redirect. The ledger
  and every message leave it out.
- **Only `X-EQL-App-Key-Status: accepted` in the answer means accepted.** Until the deadline a wrong key is answered like none: HTTP 200 and no
  such header. The scripts warn, and the app's Test says so.
- Without a key the scripts run and print a warning. After the deadline the first call ends the run with a `WikiKeyError`. "None was sent": the
  variable is not set in this terminal. "Refused the API key": mistyped or revoked. It is never tried again and never read as "no such page":
  a `catch` around a wiki call must throw a `WikiKeyError` on. `wiki-delta.sh` checks before any work.
- `node --import tsx tests/e2e/wiki-key-live.mts --live` walks the real app as a player with the owner's key: about 10 requests, one ledger line;
  only when the owner asks. Without `--live` it does the keyless half and sends nothing.
- **Signed requests, the other way in (not built):** a player app makes its own P-256 key on each PC and signs each read in an `X-EQL-Device`
  header; no account, no key to paste (`API_Documentation`, "Signed app requests"). Admins see app, username and IP address for 24 hours, and
  players must be told first. The owner kept the API key. Look here first if players find making a key too much. One request carries one of
  the two, never both.

## Rules for us

- **Every wiki text we read is cached** (owner). A scraper writes what it fetched under `scripts/sources/cache/<kind>/` and re-derives from it. A
  parser fix is a re-parse of the cache, never a hand edit of a data file.
- **1 request per second, with a User-Agent naming the fork.** Posing as Chrome was refused: it hides the bot from the site's admins, and the wiki asks bots to say who they are. No retries on permanent errors; 50 pages a request where the API allows it.
  The app's read clients share one 1000 ms turn and one quiet period after 429, `maxlag` or `ratelimited` (`src/main/wikiClient.ts`).
- The Project 1999 wiki is not asked: it answers 403.
- **Development, testing and validation send zero requests** (owner). A `--dry-run` that reads the wiki counts as a request. Real runs are the
  owner's call.
- **Every request is in the ledger** (owner: "i want to track it all"): `../wiki-usage/README.md`. A read by hand goes through
  `npx tsx scripts/wiki-call.mts --reason "<why>" action=...`, never curl or WebFetch. A hook blocks an agent's direct read
  (`scripts/community/wiki-guard.mjs`), and `tests/wikiGuard.test.mts` fails when a script opens its own connection. The hook cannot see
  inside a throwaway script file: do not write one that calls the wiki.
- **The Gaps tab reads committed data and local caches.** The one live read is the page behind a Copy click.
- **The wiki's own rule on AI text** (Help:Contents, Editing Standards): "All graphics and readable page text should be crafted by real human
  contributors". Tools may polish spelling and grammar. Gaps copies structure and the player's own measurements (levels, rates, locations),
  never generated prose.
- **Out-of-era content is not allowed on the wiki** (Help:Contents). Pages carry an era banner.

## Handing wikitext to the owner

The owner pastes our wikitext into the wiki by hand. Owner rulings:

- **Answer an ask for wikitext at once, as the last thing on screen.** One that lands mid-task pauses the task: write the page, end the visible
  answer with it, then resume. Text written between tool calls was not found.
- **Look up how the wiki lays out that fact before the first version**, in the cached pages (Conventions, below).
- **Change only what was asked.** No extra quest links, spelling fixes or reformatting. Facts only from the source the owner names (usually
  the owner's log).
- **An edit link above each page's code**, labelled with the page name: `https://eqlwiki.com/index.php?title=<Page_Title>&action=edit` (spaces as
  `_`); also for a partial edit ("replace the notes line"). One link a page.
- **Coordinates in the template's order**: a mob's `|location` is `(y, x)`.

## Page types and their templates

| Type | Template | Key fields | Our parser | Data file |
| --- | --- | --- | --- | --- |
| NPC / named mob | `{{Namedmobpage` | imagefilename, name, race, class, level, zone, location, respawn_time, special, description, known_loot, common_loot, factions, opposing_factions, related_quests | `scripts/sources/mobPage.ts`, `src/main/mobLookupParse.ts` | `mobs.json` |
| Merchant | `{{MerchantPage` | as NPC, plus items_sold (no loot fields) | same | `mobs.json` (`merchant: true`) |
| Item | `<onlyinclude>{{Itempage` | itemname, lucy_img_ID, statsblock, merchant_value, dropsfrom, relatedquests, playercrafted, recipes, soldby, foraged, notes | `src/main/itemLookupParse.ts` (`|playercrafted`: `itemCraftParse.ts`) via `scripts/scrape-items.ts` | `items.json` |
| Spell | `{{Spellpage\|` or `{{Spellpagesmart\|` | spellname, spellicon, description, classes, mana, range, casting_time, recast_time, duration, target_type, spell_type, resist, msg_cast_on_you/other, msg_wears_off, where_to_obtain | `scripts/sources/spellCache.ts` and the spell scraper | `spells.json` |
| Quest | quest templates | | `scripts/sources/questPage.ts` | `quests.json` |

A page is a mob page only if its OWN text opens the template (indirect transclusions such as
`{{:A zol ghoul knight}}` on a quest page do not count; `mobPage.ts` header).

## Conventions (measured on the cached pages)

The counts are from October to December 2026: they say which form is common, not how many there are today.

- **Era banner** first: `{{Classic Era}}` (also Kunark, Velious, Luclin, revamps, Epics). `{{Sky
  Era}}` was retired 2026-09. The banner decides a page's era (`mobs.json eraTag`).
  A page the app writes opens `{{Kunark Era}}` when any zone it knows is a Kunark zone, else
  `{{Classic Era}}`, no zone included (owner; `planner/era.ts pageEra`).
- **Does Not Exist banner**: `{{:Does Not Exist}}` above an item's template (a transclusion of the
  main-namespace page, as `{{:Item}}` is) says no player can have the item (28 pages). Not `{{DNE}}`
  ("non-Legends content", `shared/pageNotices.ts`). The parser reads it into `items.json doesNotExist: true`.
- **Level** as a range is written unspaced, `11-13` (983 pages) more often than `11 - 13` (281).
- **Location**: `|location = (y, x)`, the same order as the game's `/loc`; some pages write
  `100% @ (-1128, -2923)`.
- **Zones** on a mob page: one link, a comma list for several (143 + 43 pages), `Various` (22).
  Zone categories end the page: `[[Category:North Qeynos]]`. A category never follows a redirect,
  so it must use the wiki's own zone spelling (`Plane of Hate`, `The Hole`, `Lower Guk`), which the
  Gaps tab reads off the catalog (`src/shared/gapWikiZone.ts`).
- **Images**: NPC portraits are `npc_<name lowercase, non-alphanumerics as _>.png` (6,207 of 7,355
  named images). Upload: `Special:Upload&wpDestFile=<name>`. 6,364 of 7,954 mob pages name a file
  nobody uploaded (`mobs.json noImage`, from the cached file list).
- **Loot lines**: `<li> {{:Item}} <span class='drare'>(Rare)</span> <span class='ddb'>[...]</span></li>`.
  `{{:Item}}` TRANSCLUDES the item page (the colon is the main namespace; without it MediaWiki looks
  for `Template:Item`): the row shows what the item page offers, such as its era pill
  (`mobDropEra.ts`). `[[Item]]` is a plain link with the text only; drop GROUPS use it
  (`[[Rusty Weapons]]`), since a group page is no item page. Both follow a redirect, so a loot line
  naming a redirect title still lands on the item.
  Rarity bands (Help:Contents): Always 100%, Common >= 50%, Uncommon >= 25%, Rare >= 5%, Ultra Rare
  < 5%. The wiki's `ddb` holds loot-table data no log has; Gaps writes `[Overall: ~N%]`, the
  player's corpses over kills. The wiki writes one decimal (`25.0%`) on most pages.
- **known_loot vs common_loot**: known_loot is the mob's own drops (4,008 pages carry rate lines);
  common_loot is on 195 of 7,954 pages and holds loot shared across mobs: tables such as `Classic
  Raid Tier Treasures` (58 pages) and a zone's set loot (Plane of Fear/Hate belts and bracelets, 11
  pages each). Groups (`[[Rusty Weapons]]`) appear in both; members are listed one by one more often
  than the group link.
- **Factions**: `* [[Faction]] <span class='profac'>(-30)</span>` under `|factions` (lowered by a
  kill); `<span class='oppfac'>(10)</span>` under `|opposing_factions` (raised). `* None` when known
  to be none (most pages), `(?)` when unknown.
- **Quest faction lines** (parser `questPage.ts` `parseFactionHits`; measured on 941 cached pages, 2026-11-20): editors paste the
  game's line, mostly as a list item (`* Your faction standing with [[X]] got better.`). Three verbs: `got better` / `got worse`
  (also `has gotten`, `gets`), `has been adjusted by N` (`by (+7)`, `by -300`), `could not possibly get any better/worse`. This
  game's log prints only the last two (MEASURED.md), so a direction line is an older server's.
  - The faction is mostly a link. In `[[King Tormax (Faction)|King Tormax]]` the title is the wiki's and the label the game's.
    Plain text is read when it is the game's spelling. Run-together names (`LegionofCabilis`; 119 lines on 31 pages, an older
    server's log) are not read.
  - A figure can stand beside a direction verb (`got better. (+5)`, `got better. +1`, `<span class='profac'>(-30)</span> got
    worse`), always signed like the verb. Not figures: `(10+)`, `+3?`, `(-20 or more)`, `[likely +5]`, `<<+5 in EQL>>`.
  - Prose about raising or losing faction (`Faction improves with [[X]]`) is never read.
  - One list per page, each faction at its first line; a later figure fills it only when it points the same way. A page with
    several turn-ins (Muffin Quests, Plaguebringer Proof) states one mixed list: the parse has no turn-in blocks.
  - `! ''' Required Faction: '''` in the top table is a standing the giver wants. It names no faction and is not read.
- **Item handed out by an NPC** (a quest container, a note): the giver goes in `|dropsfrom`, as a
  drop does: a `[[Zone]]` line, a blank line, then `* [[NPC]] - Gives it to you when you ...`
  (Klunga's Bracelet, Incomplete Blackbox, Stem of Candlestick). Not in `|notes` prose. The quest goes in `|relatedquests` as
  `* [[Quest]]` only when its name is known, and the page carries
  `[[Category:Quest Items]]`.
- **Item soldby**: `{{ItemWhereTable|` + `{{ItemWhereRow | [[Zone]] | [[Vendor]] | | (x, y) }}` on
  1,243 of 1,278 pages that fill it. A page with one seller written as a bare `[[Zone]]` /
  `* [[Vendor]]` list is left as it is: the vendor's loc belongs on the vendor's mob page, and
  reformatting the item page to carry it is cleanup, not a fact (owner). The other row template is `{{ItemWhereRowVel| ... }}` (a
  Velious-era row, read as `velious`); a struck vendor (`<s>[[Gralbug]]</s>`, "No longer sells") is no
  seller. Parsed into items.json `soldBy` (src/main/itemSoldByParse.ts).
- **Merchant items_sold**: `<li> {{:Item}} <span class='ddp'>(5gp 2sp 4cp)</span>`. A scroll has no item
  page: `<li> [[Animate Dead|Spell: Animate Dead]]` links the spell page under the scroll's name
  (`Spell:` or `Song:`; none transclude `{{:Spell: X}}`).
- **merchant_value** (item): `2s 7c` style.
- **Item lore text** (the in-game Lore tab, e.g. "The Cloth Seems To Be Moving") goes in
  `|notes = {{Item Lore|<text>}}`, not in `statsblock` and not in a `== Lore ==` section (that
  heading is for NPC pages). 624 of 772 `{{Item Lore|` uses in the cache sit in `|notes`; several
  same-named variants list one `{{Item Lore|...}}` each.
- **Foraged items**: `|foraged =` then a blank line and one `* [[Zone]]` per zone (`* ?` or
  `* Various` when unknown); after `</onlyinclude>` add `[[Category:Foraged]]` plus a
  `[[Category:<Zone>]]` per zone (`[[Category:Tradeskill Ingredient]]` when it is one).
- **BACKSTAB default** (`Template:Itembox`): the box draws `BACKSTAB: <DMG>` under
  the DMG line when the statsblock holds `Skill: Piercing`, `DMG:` and no `BACKSTAB:`, and its Class
  line holds `ROG` or `ALL` (substrings: `ALL except CLR` counts; `1H Piercing` does not). The page
  text never states it, so a parse adds it (`wikiDefaultBackstab`). The same box also draws
  `DMG Bonus: N @ lvl 50` (DATA_REFRESH.md).
- **Replaced items** : no template field; a sentence in `|notes` or the page head,
  "Replaces [[X]]." on the new page, "Replaced by [[X]]" / "Replaced with [[X]]" on the old one, "Replaced the
  [[X]]" / "This item replaced the no longer dropping [[X]]", and `{{Delete}} Replaced with X in EQL` (unlinked) on
  the pre-upgrade Plane of Sky rewards. Often only one end says it. Parser
  `main/itemReplacedParse.ts` (items.json `replaces` / `replacedBy`), joined both ways by `main/itemReplaced.ts`.
- **statsblock flag line** (first line, measured 2026-10-20 on 11,594 cached pages): mostly classic
  caps, `MAGIC ITEM` 4,988, `LORE ITEM` 4,070, `NO DROP` 2,920; newer pages copy the Legends
  tooltip as-is (`Lore Equipped, No Trade, Quest`: No Trade 612, Lore Equipped 423, Quest 617).
  The temporary flag is `TEMPORARY` (146), rarely `NO RENT` (14): e.g. `LORE ITEM  NO DROP
  TEMPORARY<br>`. `LORE EQUIPPED` (33) is the caps form of "Lore Equipped".
- **Item lore missing**: 466 pages carry `{{Item Lore Missing}}` in `|notes` (813 have
  `{{Item Lore|`); a screenshot of the Lore tab replaces it.
- **Spell pages**: NPC-only spells say `| classes =` then `This spell is cast by NPCs only.` and
  carry `[[Category:NPC Only Spells]]` (321 and 311 of 354 cached NPC-only pages).
- **Redirects** send common spellings to the page (`Hoptor Thaggelum` -> `The Ghoul Lord`; item
  links such as `A Wooden Heart` -> `Wooden Heart`). Pages titled with an article (`A skeletal
  finger`) are reached from the bare name by a redirect. The wiki asks that prefixes like a, an, the
  stay in titles where they match the game (Help:Contents, NPCs).
- **Disambiguation**: same-named NPCs get a qualifier, `Orc Centurion (Crushbone)`; `Cazic-Thule
  (God)`. Pick by zone, never guess (`src/shared/gapMobPage.ts`).
- **Create a page**: the wiki's editor on a new title offers "Create from a Blueprint" (the first
  `<pre>` under each Help:Contents heading ending in "Blueprint"). The Gaps tab's Create page link is
  `index.php?title=<Title>&action=edit&redlink=1`; on an existing title it lands on the page.

## What the log can and cannot give a page

- From the log: level range (`/con`), location (`/loc` within 10 s of a hail or `/con`), loot and
  rates (corpses over kills), an item's forage zones (`|foraged`), its tradeskill (a skill-up in the
  combine's second), Tradeskill Ingredient (a loot line stored it in the tradeskill depot), factions with their amounts and direction, merchant status (a quote,
  a purchase, a sale), forage zones, Rampage and Flurry (`special`), the vendor value from an
  instant sale on loot (sale x 1.4 / 1.05, MEASURED.md).
- From the log by inference: an item an NPC handed over for a keyword, the giver line under
  `|dropsfrom` (`shared/gapNpcGifts.ts`). Mostly the game prints no give line; the say, the NPC's answer and
  the item's first mention in a merchant's offer a minute later are what the log has (MEASURED.md,
  "Items an NPC hands over for a keyword"), so the app fills it in marked "from your log, check before
  saving". A give line (`You have been given: X` after the NPC's words) names its giver outright: the
  same `|dropsfrom` line, with the words said before it. A known item's page that lacks either giver is a Drops Update row whose Copy reads the page
  and shows the line added (`shared/gapGiftUpdates.ts`, `gapDropsFromMerge.ts`).
- From the game's own files at runtime (owner, for spell pages only): classes and
  levels, mana, range, cast and recast time, resist, the three messages
  (`src/main/gapSpellFacts.ts`; field map in `src/main/resist/spellsUsParse.ts`).
- Never from the log: stats, slot, icon, race, HP, damage, respawn time (death-to-death floors at
  the fight length), summons or immunities (Legends prints none), a merchant's stock (vendor stock
  and player resells cannot be told apart; owner).
  Spells are the exception the owner asked for: a scroll the log saw a merchant quote or
  sell is kept (`spellVendors`) and offered as a `{{SpellWhereRow` to add, marked "from your log, check
  before saving" (areas/spells.md, "Where a spell comes from"); a pair with no stock evidence (seen once, no class vendor)
  is held back as a possible player resell (`spellVendorStock.ts`).
- Looked into and not used for a page:
  - `Your X (Exaltation) <message>.` The five messages name no page field, and the wiki hardly mentions exaltations.
  - `cannot be moved into <Bag> because it is too big to fit` gives only a lower bound on Size.
  - `You offered N X to Y`: an offer is not an accepted turn-in (owner). An item named in chat is a player's word, not the game's.
  - A recipe's trivial: skill-ups stop at it, so the log cannot state it.
  - Lore, flags and charges are never in the log (owner: "lore flags we can't gather here"). They come from a picture of the item window.
  - The inventory export cannot give the `Slot:` line (owner): an item fits several slots and may lie in a bag. Its `ID` column is the item's
    id, not its icon. Its `Slots` column is a bag's size, and 11, of unknown meaning, on everything else.

## The caches (where each wiki text lives)

| Kind | Path | Committed | Refresh |
| --- | --- | --- | --- |
| Items | `scripts/sources/cache/items/` | no (~30 MB) | `scrape:items`, the delta |
| Mobs | `scripts/sources/cache/mobs/` | no | `scrape:mobs`, the delta |
| Spells | `scripts/sources/cache/spells/` | yes | `scrape:spells` (revid-checked), the delta |
| Quests | `scripts/sources/cache/quests/` | yes; its text also ships as the Quests tab's Wiki guide (`scripts/vite/questGuidePlugin.ts`, credited per page: CC BY-SA 4.0, and CC BY-NC-SA 4.0 for edits since 2026-12-24) | `scrape:quests`, the delta |
| Classes | `scripts/sources/cache/classes/` | yes | `scrape:classes` |
| Era verdicts | `scripts/sources/cache/page-era/` | yes | `scrape:page-era` |
| Drop groups | `scripts/sources/cache/drop-groups/pages.json` | yes | `scrape-drop-groups.ts` |
| File list | `scripts/sources/cache/files/files.json` | yes | `scrape-wiki-files.ts` |
| Rendered pages | `scripts/sources/cache/rendered/` | no | posky, bosses |
| Redirects | `scripts/sources/cache/redirects/redirects.json` | yes | `scrape-mob-redirects.ts`, kept current by the delta |
| Every other page | `scripts/sources/cache/pages/` | yes | the delta |
| The GitHub data pack | `scripts/sources/cache/eoz/` | no | `eoz-compare.mts` |
| Tradeskill guides | `scripts/sources/cache/guides/` | yes | DATA_REFRESH.md, "The two tradeskill guides" |
| Quest pack extract | `scripts/sources/cache/quest-pack/` | yes | DATA_REFRESH.md, "The quest pack" |
