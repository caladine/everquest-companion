# whats-new: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-02 | owner | Preferences -> What's new shows the community build's own versions and what changed in each, not only the original app's releases. | built (test.20 on, newest first, above the original app's history; generated from the `Test build` commits; known issues on the newest) |
| 2026-12-23 | owner | "I think we need a dedicated what's new page on the side not just hidden in prefences." With it, a way to tell players about the wiki key (wiki-traffic.md, same date). | built on branch `wiki-key-whatsnew`, not seen on screen, e2e updated but not run: a What's new row at the sidebar's foot, over Open GitHub issue and Preferences, in no group (a folded heading would hide its mark), hideable like any tab. The page draws the same panel as Preferences > What's new, which stays; the version line's icon, the teaser and the Version row open the page. A small dot on the row while a release or a notice is unread; opening the page clears it. Standing notices at the top (`shared/whatsNewPage.ts STANDING_NOTICES`, one entry each), each can be hidden, with "Show hidden notices (N)" to bring them back; the first is the wiki key. Pinned by `tests/whatsNewPage.test.mts`. |
| 2026-12-26 | owner | The wiki key notice "could be more clear as most things don't use the account but this makes it sound like an account is used for normal operations of my app". | built (`chat-jump-scroll-1226`): the title says no wiki account or key is needed to use the app; the key is named as one optional extra, for people who edit the wiki; the button says "(optional)". Same notice id, so players who read or hid it are not marked again. |
