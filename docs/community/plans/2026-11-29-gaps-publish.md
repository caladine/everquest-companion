# Publish to wiki, with a review

Built: a missing page (item, spell, redirect, mob, merchant) can be made, and the empty fields of a mob or merchant page filled, from the Gaps details pane. Rules:
[areas/gaps-and-wiki.md](../agent/areas/gaps-and-wiki.md), "Copy and Publish". The wiki's edit API: [WIKI.md](../agent/WIKI.md). Code: `src/main/wikiEdit/`,
`src/shared/wikiPublish.ts`. The ask (owner, 2026-11-29): "8 with the review", in [gaps-tab.md](../requirements/gaps-tab.md).

## Left

- **It has never been tried on the real wiki.** The first real publish is the owner's.
- **Updating other pages is not built:** items (forage, icon, recipe, drop sources), quests, the drops and factions of a mob page, respawn, AA rows. Each needs its own field-by-field merge
  against the fresh page, as mob pages have.
- Uploading pictures is not built. The owner's call.
- The loot sender and Publish each pace themselves, so both busy at once can make two requests in one second.
- An item, spell or redirect row refuses any page that exists, even a nearly empty one.

## Why it works this way

- The review reads the exact title without following redirects, and searches in the same request. A page under other capitals is found and refused instead of doubled.
- A new page is sent with `createonly`; an update with `nocreate`, `baserevid` and `starttimestamp`; always `assertuser` and `md5`.
- **Never send `basetimestamp`.** With it MediaWiki ignores a conflict with the same account's own later edit, so a change the player made in the browser after the review would be
  overwritten.
- The bot password needs "Edit existing pages" and "Create, edit, and move pages". A missing grant is named before anything is written.
- Sign out and Delete stored credentials belong to the saved sign-in, so they end the loot sender's session too.

## Questions for the owner

1. Which missing page is the first real try? Default: one missing item from the owner's own list.
2. The two grants on the same bot password as loot (default), or a second one only for publishing?
3. The edit summary is fixed ("New page from in-game observations, via EQ Legends Companion"). Keep it, or let the player type one?
4. Next to build: item fields first (default), then quests?
5. Publish on the row icons too, or only in the details pane (default)?
