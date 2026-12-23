// wikiKeyEnv.ts — the owner's eqlwiki API key for the development scripts, in one place (owner,
// 2026-12-23; docs/community/agent/WIKI.md, "The API key"). From 2026-12-31 17:00 UTC the wiki answers
// 403 `eql-key-required` to an api.php call that is neither signed in nor carries a key. wikiApi.ts and
// deltaApi.ts both take the header from here, so the rules cannot drift:
//
//  - the key comes from the environment (EQL_WIKI_API_KEY) and nowhere else: never a file in the repo;
//  - it goes to https://eqlwiki.com/api.php only: no other wiki, no image, no other host;
//  - a request that carries it follows no redirect, so nothing can hand it on: a 3xx is an answer that
//    is not 2xx, which both clients throw on at once;
//  - it is never printed: no message here holds the value, and the ledger's text goes through `hideWikiKey`.

import { WIKI_KEY_HEADER, WIKI_KEY_REQUIRED, WIKI_KEY_STATUS_HEADER, WIKI_KEYS_URL } from '../../src/shared/wikiKey'

/** eqlwiki's API endpoint: the one address the key may go to. */
export const EQL_API = 'https://eqlwiki.com/api.php'
export const WIKI_KEY_ENV = 'EQL_WIKI_API_KEY'
/** From this moment a call without a key is refused. */
export const WIKI_KEY_DEADLINE = '2026-12-31T17:00:00Z'

const MAKE_ONE = `Signed in on the wiki, make a key at ${WIKI_KEYS_URL}, set the environment variable ${WIKI_KEY_ENV} to it, open a new terminal and run this again.`

/**
 * No usable key, or the wiki refused it. Deliberately NOT a WikiError: several scrapers read a WikiError
 * as "no such page", and a refused key must end the run instead.
 */
export class WikiKeyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WikiKeyError'
  }
}

/** The key, trimmed, or null when none is set. A value that is no key throws, without showing it. */
export function readWikiKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const key = env[WIKI_KEY_ENV]?.trim() ?? ''
  if (key === '') return null
  // Printable ASCII only: fetch would refuse the rest itself, with the value in its message.
  if (!/^[\x21-\x7e]+$/.test(key)) {
    throw new WikiKeyError(`${WIKI_KEY_ENV} is not a key: it holds a space, a line break or another character no key has. Copy the key again; its value is not shown here.`)
  }
  return key
}

const isEqlApi = (url: string): boolean => url === EQL_API || url.startsWith(`${EQL_API}?`)
/** Both clients name their headers in a plain object. */
const headersOf = (init: RequestInit): Record<string, string> => (init.headers ?? {}) as Record<string, string>
const carriesKey = (init: RequestInit): boolean => WIKI_KEY_HEADER in headersOf(init)

const warned = new Set<string>()
function warnOnce(line: string): void {
  if (warned.has(line)) return
  warned.add(line)
  console.warn(line)
}

/** Tests: warn again. */
export function resetWikiKeyWarnings(): void {
  warned.clear()
}

/** `init` with the key, for a call to eqlwiki's api.php when a key is set; else `init` as it came. */
export function withWikiKey(url: string, init: RequestInit): RequestInit {
  if (!isEqlApi(url)) return init
  const key = readWikiKey()
  if (key === null) {
    warnOnce(`No wiki API key: ${WIKI_KEY_ENV} is not set. eqlwiki refuses calls without one from ${WIKI_KEY_DEADLINE}.`)
    return init
  }
  return { ...init, headers: { ...headersOf(init), [WIKI_KEY_HEADER]: key }, redirect: 'manual' }
}

/** What to say when the wiki refused `init` for its key: none was sent, or the one sent is no good. */
export function wikiKeyRefusal(init: RequestInit): WikiKeyError {
  return new WikiKeyError(
    carriesKey(init)
      ? `eqlwiki refused the API key in ${WIKI_KEY_ENV} (${WIKI_KEY_REQUIRED}): it is mistyped or revoked. ${MAKE_ONE}`
      : `eqlwiki needs an API key and none was sent (${WIKI_KEY_REQUIRED}): ${WIKI_KEY_ENV} is not set. ${MAKE_ONE}`
  )
}

/** Throws when a 403 from eqlwiki's API is about the key. Reads the body, so only for an answer given up on. */
export async function throwIfKeyRefused(url: string, init: RequestInit, res: Response): Promise<void> {
  if (res.status !== 403 || !isEqlApi(url)) return
  if ((await res.text()).includes(WIKI_KEY_REQUIRED)) throw wikiKeyRefusal(init)
}

/** Before the deadline a bad key is answered like none: 200 and no status header (seen 2026-12-23). Say once that the wiki did not take it. */
export function noteKeyStatus(init: RequestInit, res: Response): void {
  const status = res.headers.get(WIKI_KEY_STATUS_HEADER)
  if (status === 'accepted' || !carriesKey(init) || (status === null && !res.ok)) return
  warnOnce(`eqlwiki did not accept the API key in ${WIKI_KEY_ENV}; its calls are refused from ${WIKI_KEY_DEADLINE}. Check it at ${WIKI_KEYS_URL}.`)
}

/** For the ledger: what became of the key on a call to eqlwiki's API; undefined for any other address. */
export function keyOutcome(url: string, init: RequestInit, res: Response | null): string | undefined {
  if (!isEqlApi(url)) return undefined
  if (!carriesKey(init)) return 'not sent'
  return hideWikiKey(res?.headers.get(WIKI_KEY_STATUS_HEADER) ?? 'no status').slice(0, 40)
}

/** `text` without the key, for what a run writes down about itself (its arguments, its reason). */
export function hideWikiKey(text: string): string {
  const key = process.env[WIKI_KEY_ENV]?.trim() ?? ''
  return key === '' ? text : text.replaceAll(key, '[wiki key]')
}

/** Before a run that reads the wiki: `stop` when it could only be refused, `warn` while it still works. */
export function wikiKeyPreflight(now: Date, env: NodeJS.ProcessEnv = process.env): { stop?: string; warn?: string } {
  try {
    if (readWikiKey(env) !== null) return {}
  } catch (err) {
    return { stop: (err as Error).message }
  }
  if (now.getTime() >= Date.parse(WIKI_KEY_DEADLINE)) {
    return { stop: `eqlwiki has needed an API key since ${WIKI_KEY_DEADLINE} and ${WIKI_KEY_ENV} is not set. ${MAKE_ONE}` }
  }
  return { warn: `${WIKI_KEY_ENV} is not set. This run still works, but from ${WIKI_KEY_DEADLINE} it stops here. ${MAKE_ONE}` }
}
