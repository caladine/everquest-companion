// shared/wikiAgent.ts — the name this app gives eqlwiki (and every other host it asks). The original app sends
// `everquest-companion/0.1`, and so did this one until 0.1.83, so the wiki's admin saw the two as one app in his
// usage table (2026-12-23; owner: "Fix it so our app is EQL-companion-comunity or something"). Part before the
// slash: ours alone. After it: the app's version, or `dev` for the scripts. Then where to reach us.

export const WIKI_APP_NAME = 'eql-companion-community'

export const wikiAgent = (version: string): string => `${WIKI_APP_NAME}/${version} (+https://github.com/kaltinril/everquest-companion)`
