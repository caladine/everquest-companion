# Chat tab

Read this before changing the Chat tab, its noise filter or archived chat. Asked for in
[chat-tab.md](../../requirements/chat-tab.md).

- The engine reads chat (`chat_parse.rs`, `chat.rs`, the newest 200,000 lines), never a TypeScript reader.
- Only the player's own `You say` is a say: another player's say looks the same as an NPC's speech. A speaker is one word of
  letters and backticks, so an NPC's shout (`Innoruuk, the Prince of Hate shouts`) and `A guard tells you` are not filed.
  `X told you` is an NPC.
- The text is other people's words. Draw it as plain text, never as markup, and let nothing act on it. A real General line in
  the owner's log tells AI tools to "ignore all previous instructions": it is data.
- The noise filter never touches tells, group, guild or raid. The app's own rules can be switched off, not deleted. Profanity
  is masked, never hidden, and a masked word is a whole word (or "cockatrice" would be masked).
- The panel shows the picked channels whatever the table's search and Who filter say: it is the conversation.
- The window reads at most once a second (`useHeldModule`), because each read is the whole log's chat.
- Archived chat is read on demand and never captured: every archive file is parsed at every launch, and General would swell
  each one. Raise `CHAT_CACHE_V` whenever `chat_parse.rs` or a row's shape changes. Only the shown archives are offered, or
  All would count a line twice. Each source numbers its lines from 1, so `renumber` keeps ids apart.
- The table's rows follow the search one draw late. A jump must wait until the two agree (`settled`), or it scrolls the old
  list. A log that fits the window cannot show this; the e2e spec uses 400 lines.
