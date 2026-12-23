// shared/wikiKey.ts — the player's own eqlwiki API key: its states and words (owner, 2026-12-23;
// docs/community/requirements/wiki-traffic.md). From 2026-12-31 17:00 UTC the wiki answers 403
// `eql-key-required` to an Action API call that is neither signed in nor carries a key. A key names the
// app and the account that made it and grants nothing else, so it is NOT the Bot password the drop
// database and Publish sign in with (shared/wikiSignIn.ts): the two are saved, shown and deleted apart.
// The wiki forbids a key inside a downloadable app, so each player makes their own; the app ships none.

/** Where a signed-in wiki user makes and revokes keys. */
export const WIKI_KEYS_URL = 'https://eqlwiki.com/Special:ApiKeys'
/** The request header the key travels in, to `api.php` only. Never in a URL, a log or a ledger line. */
export const WIKI_KEY_HEADER = 'X-EQL-App-Key'
/** The wiki's answer about the key: `accepted` when it took it. */
export const WIKI_KEY_STATUS_HEADER = 'X-EQL-App-Key-Status'
/** The API error code of a call that needed a key and had none, or a bad one (HTTP 403). */
export const WIKI_KEY_REQUIRED = 'eql-key-required'
/** The Preferences section the key is set in (`prefs.openSection`). */
export const WIKI_KEY_SECTION = 'wiki-key'

/** none: no key saved. saved: not used yet. accepted: the wiki took it. rejected: the wiki refused it,
 *  and nothing is asked again until it is replaced. */
export type WikiKeyState = 'none' | 'saved' | 'accepted' | 'rejected'

/** What a renderer may know. The key itself never leaves main. */
export interface WikiKeyStatus {
  state: WikiKeyState
  /** false: this computer cannot encrypt a saved key, so none can be saved. */
  encryptionAvailable: boolean
  /** A key is on disk but this computer cannot decrypt it: `state` is none, and it must be pasted again. */
  unreadable?: true
}

export interface WikiKeyReply {
  ok: boolean
  /** One plain sentence for the card. */
  message: string
  status: WikiKeyStatus
}

/** Why a live wiki read gave no answer: no key saved, the key refused, or the wiki out of reach. */
export type WikiReadMiss = 'noKey' | 'keyRejected' | 'offline'

/** A key worth sending: saved, and not refused. */
export const wikiKeyUsable = (s: WikiKeyState): boolean => s === 'saved' || s === 'accepted'

export const WIKI_KEY_SAID = {
  free: 'Keys are free: the wiki gives them out, this app sells nothing.',
  rejected: 'The wiki refused this key. Nothing more is sent until you paste a new one.',
  noEncryption: 'This computer cannot encrypt a saved key, so none can be saved.'
} as const

/** The state line's words in Preferences. */
export function wikiKeyWords(s: WikiKeyStatus): string {
  if (s.unreadable === true) return 'The saved key cannot be read on this computer. Paste it again.'
  switch (s.state) {
    case 'none':
      return 'No key saved.'
    case 'saved':
      return 'Saved, not used yet.'
    case 'accepted':
      return 'Saved. The wiki accepted it.'
    case 'rejected':
      return WIKI_KEY_SAID.rejected
  }
}
