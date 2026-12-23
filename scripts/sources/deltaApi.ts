// deltaApi.ts — scrape-delta.mts's only network code. One serialized GET at a time, a gap after
// every request (failed ones included), 50 pages per content request, no retry on a 4xx. Every attempt
// is counted in the run's wiki ledger (wikiLedger.ts) and carries the owner's API key (wikiKeyEnv.ts).

import {
  emptyFeed,
  foldRcRow,
  readRevPages,
  type FeedChanges,
  type PageIds,
  type PageTexts,
  type RcRow,
  type RevPage
} from './deltaPages'
import { WIKI_KEY_REQUIRED } from '../../src/shared/wikiKey'
import { EQL_API, keyOutcome, noteKeyStatus, throwIfKeyRefused, wikiKeyRefusal, withWikiKey } from './wikiKeyEnv'
import { hostOf, kindOf, recordWikiCall, type WikiCall } from './wikiLedger'

const UA = 'eqcompanion-delta (+https://github.com/kaltinril/everquest-companion; one serialized req/s)'
const MAX_RETRIES = 5
const BATCH = 50

/** The gap between requests, and every request this process made (tests set the gap to 0). */
export const pacing = { delayMs: 1000, requests: 0 }

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Wait before a retry: the server's Retry-After when it gave a usable one, else our backoff. */
function retryDelayMs(res: Response, backoff: number): number {
  const retryAfter = Number(res.headers.get('retry-after'))
  return Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoff
}

/** One request as asked: its address, its headers, its kind for the ledger and its name for a message. */
interface Ask {
  url: string
  init: RequestInit
  kind: string
  what: string
}

/** The response, or null for a network failure worth retrying (the last one is thrown); and its ledger record. */
async function fetchOnce(ask: Ask, lastTry: boolean, retry: boolean): Promise<{ res: Response | null; rec: WikiCall }> {
  const { url, init, kind } = ask
  pacing.requests++
  const t0 = Date.now()
  const note = (res: Response | null): WikiCall =>
    recordWikiCall({ kind, host: hostOf(url), status: res?.status ?? null, ms: Date.now() - t0, retry, error: res === null || res.status >= 400, key: keyOutcome(url, init, res) })
  try {
    const res = await fetch(url, init)
    noteKeyStatus(init, res)
    return { res, rec: note(res) }
  } catch (err) {
    const rec = note(null)
    if (lastTry) throw err
    return { res: null, rec }
  }
}

/**
 * The body, or null to retry: 429/5xx, and a maxlag deferral (HTTP 200 with an error body).
 * A permanent 4xx throws at once, a refused or missing key with what to do about it. Any other
 * error body throws too: a delta built on a half-answered query is silently wrong.
 */
async function readBody<T>(res: Response, rec: WikiCall, lastTry: boolean, ask: Ask): Promise<T | null> {
  if (!res.ok) {
    if ((res.status === 429 || res.status >= 500) && !lastTry) return null
    await throwIfKeyRefused(ask.url, ask.init, res)
    throw new Error(`${res.status} ${res.statusText} for ${ask.what}`)
  }
  const body = await res.text()
  rec.bytes = Buffer.byteLength(body)
  const j = JSON.parse(body) as T & { error?: { code?: string } }
  rec.error = j.error !== undefined
  if (j.error?.code === 'maxlag' && !lastTry) return null
  if (j.error?.code === WIKI_KEY_REQUIRED) throw wikiKeyRefusal(ask.init)
  if (j.error) throw new Error(`wiki error ${j.error.code ?? '?'} for ${ask.what}`)
  return j
}

/** One serialized GET: maxlag=5, the gap after every request, backoff honouring Retry-After. */
async function api<T>(params: Record<string, string>): Promise<T> {
  const query = { format: 'json', formatversion: '2', maxlag: '5', ...params }
  const url = `${EQL_API}?${new URLSearchParams(query).toString()}`
  const ask: Ask = {
    url,
    init: withWikiKey(url, { headers: { 'User-Agent': UA } }),
    kind: kindOf(params),
    what: `${params.action} ${params.list ?? params.prop ?? ''}`
  }
  let wait = Math.max(pacing.delayMs, 1)
  for (let attempt = 0; ; attempt++) {
    const lastTry = attempt >= MAX_RETRIES
    const { res, rec } = await fetchOnce(ask, lastTry, attempt > 0)
    await sleep(pacing.delayMs)
    const j = res ? await readBody<T>(res, rec, lastTry, ask) : null
    if (j) return j
    await sleep(res ? retryDelayMs(res, wait) : wait)
    wait *= 2
  }
}

/**
 * The wiki keeps recentchanges for a limited age ($wgRCMaxAge, 90 days by default). If its
 * OLDEST row of any kind is newer than `sinceIso`, changes in the gap are gone from the feed and
 * a delta would silently miss them: refuse, and say a full scrape is due.
 */
export async function assertFeedReaches(sinceIso: string): Promise<void> {
  const j = await api<{ query?: { recentchanges?: { timestamp: string }[] } }>({
    action: 'query',
    list: 'recentchanges',
    rcdir: 'newer',
    rclimit: '1',
    rcprop: 'timestamp'
  })
  const oldest = j.query?.recentchanges?.[0]?.timestamp
  if (!oldest || Date.parse(oldest) > Date.parse(sinceIso)) {
    throw new Error(
      `recentchanges reaches back only to ${oldest ?? '(empty)'}, not to ${sinceIso}: ` +
        'the delta cannot see the gap. Run the full scrapers (npm run scrape:items, scrape:mobs, ' +
        'scrape:spells, scrape:quests).'
    )
  }
}

export interface FeedRead {
  feed: FeedChanges
  requests: number
  /** requests spent only on rows older than `newerThan` (the older files' extra window) */
  extra: number
}

/**
 * Every page of `namespace` (articles; 6 is File:) edited or created since `sinceIso` (by id),
 * every title a log row names. The feed walks backward in time, so the requests after the first
 * row older than `newerThan` are the price of the oldest file's window alone.
 */
export async function changedPages(sinceIso: string, newerThan: string, namespace = '0'): Promise<FeedRead> {
  const read: FeedRead = { feed: emptyFeed(), requests: 0, extra: 0 }
  let rccontinue: string | undefined
  let crossed = false
  for (;;) {
    const params: Record<string, string> = {
      action: 'query',
      list: 'recentchanges',
      rcend: sinceIso, // rc walks backward in time; end = oldest bound
      rclimit: '500',
      // sha1 rides the same rows: a page whose newest text is the text we hold is not read again.
      rcprop: 'title|ids|sha1|loginfo|timestamp',
      rctype: 'edit|new|log',
      rcnamespace: namespace
    }
    if (rccontinue) params.rccontinue = rccontinue
    if (crossed) read.extra++
    read.requests++
    const j = await api<{
      query?: { recentchanges?: RcRow[] }
      continue?: { rccontinue?: string }
    }>(params)
    for (const rc of j.query?.recentchanges ?? []) {
      foldRcRow(rc, read.feed)
      if ((rc.timestamp ?? '') < newerThan) crossed = true
    }
    rccontinue = j.continue?.rccontinue
    if (!rccontinue) return read
  }
}

/** Everything the run read: wikitext by title, what could not be read, ids and revids. */
export interface Reads extends PageIds {
  pages: PageTexts
  unapplied: string[]
}

export const emptyReads = (): Reads => ({
  pages: new Map(),
  unapplied: [],
  pageids: new Map(),
  revids: new Map()
})

/**
 * Wikitext and revid of `ids` (pageids or titles), 50 per request. A `continue` here means the
 * wiki cut the batch short and some pages came back without content: refuse rather than drop
 * their edits without a word.
 */
export async function fetchWikitext(
  by: 'pageids' | 'titles',
  ids: string[],
  reads: Reads
): Promise<void> {
  for (let i = 0; i < ids.length; i += BATCH) {
    const j = await api<{ query?: { pages?: RevPage[] }; continue?: unknown }>({
      action: 'query',
      prop: 'revisions',
      rvprop: 'ids|content',
      rvslots: 'main',
      [by]: ids.slice(i, i + BATCH).join('|')
    })
    if (j.continue) {
      throw new Error(`revisions batch at ${i} came back continued; content would be missing`)
    }
    readRevPages(j.query?.pages ?? [], reads.pages, reads.unapplied, reads)
    console.log(`  content by ${by} ${Math.min(i + BATCH, ids.length)}/${ids.length}`)
  }
}

/**
 * Every ns0 article, whatever template it uses (owner, 2026-10-29), 500 a request. Redirects are left
 * out: the redirect cache (scrape-mob-redirects.ts, kept current by the delta) holds them.
 */
export async function listAllPages(): Promise<{ pageid: number; title: string }[]> {
  const out: { pageid: number; title: string }[] = []
  let apcontinue: string | undefined
  for (let page = 0; page < 400; page++) {
    const j = await api<{
      query?: { allpages?: { pageid: number; title: string }[] }
      continue?: { apcontinue?: string }
    }>({
      action: 'query',
      list: 'allpages',
      apnamespace: '0',
      apfilterredir: 'nonredirects',
      aplimit: '500',
      ...(apcontinue ? { apcontinue } : {})
    })
    if (!j.query) throw new Error('allpages came back without a query block')
    for (const p of j.query.allpages ?? []) out.push({ pageid: p.pageid, title: p.title })
    apcontinue = j.continue?.apcontinue
    if (!apcontinue) return out
  }
  throw new Error('allpages: still continuing after 400 requests, refusing a truncated list')
}

/** scrape-spells.ts's page universe: every ns0 page embedding Template:Spellpage, 500 a request. */
export async function listSpellPages(): Promise<{ pageid: number; title: string }[]> {
  const out: { pageid: number; title: string }[] = []
  let eicontinue: string | undefined
  for (let page = 0; page < 200; page++) {
    const j = await api<{
      query?: { embeddedin?: { pageid: number; title: string }[] }
      continue?: { eicontinue?: string }
    }>({
      action: 'query',
      list: 'embeddedin',
      eititle: 'Template:Spellpage',
      einamespace: '0',
      eilimit: '500',
      ...(eicontinue ? { eicontinue } : {})
    })
    if (!j.query) throw new Error('embeddedin came back without a query block')
    for (const p of j.query.embeddedin ?? []) out.push({ pageid: p.pageid, title: p.title })
    eicontinue = j.continue?.eicontinue
    if (!eicontinue) break
  }
  return out.sort((a, b) => a.pageid - b.pageid)
}
