// wikiDrops.ts — the drop-database read behind the mob page's "wiki 12%" (a share of reported drops)
// (owner, 2026-11-29: "sure we can consume that data, just as long as we don't lose value";
// requirements/drop-db-submit.md, wiki-traffic.md). Electron-free: the IPC module (ipc/wikiDrops.ts)
// hands it the cache file, the switch and a wiki client.
//
// THE WIKI'S RULES (agent/WIKI.md) ARE THE SHAPE OF THIS FILE:
//   - Nothing is asked while the player's switch is off (Preferences > Loot to the wiki; off by
//     default). The switch is read on every call, so turning it off stops the next read.
//   - One NPC at a time, on demand: the mob page asks for the one mob it shows (its name, and its
//     wiki page title when that differs), never the whole database.
//   - Every answer is kept on disk for a day (`wiki-drops-cache.json` in userData), so a mob page
//     opened again asks nothing. A failed read is not cached; the same name is not asked again for
//     ten minutes, and a stale answer, when there is one, is shown instead.
//   - One request per second: the client's own queue is spaced 1 s (wikiClient.ts), and its
//     429/5xx cooldown silences it. Two pages asking the same name share one request.
//   - Every request is in this machine's `wiki-requests.jsonl` as `wiki drops` (wikiUsage.ts), and
//     sends the fork's User-Agent.
//   - No usable wiki key (wikiKey.ts, 2026-12-23): nothing is asked and no failure is booked, so the first
//     read after a key is saved goes out at once.
//   - While the switch is off, or no answer came, the data pack's committed copy answers (`deps.pack`,
//     main/observedDrops.ts; 2026-12-22): local, no request.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import {
  parseWikiDrops,
  wikiDropShares,
  wikiNpcTitle,
  WIKI_DROPS_MAX_NAMES,
  WIKI_DROPS_NAME_MAX,
  type WikiDropRow,
  type WikiDropsPack,
  type WikiDropsReply
} from '../shared/wikiDrops'
import type { WikiReadMiss } from '../shared/wikiKey'

/** How long an answer is shown without asking again. The wiki's own cache is 5 minutes; loot
 *  reports for one mob move slowly, and the wiki asked to be read lightly. */
export const WIKI_DROPS_TTL_MS = 24 * 60 * 60 * 1000
/** After a failed read, the same name is not asked again for this long. */
export const WIKI_DROPS_RETRY_MS = 10 * 60 * 1000
/** Names kept on disk; the oldest go first. */
export const WIKI_DROPS_CACHE_MAX = 400

interface CacheEntry {
  at: number
  rows: WikiDropRow[]
}

export interface WikiDropsDeps {
  /** The JSON cache; null keeps answers in memory only. */
  file: string | null
  /** The player's switch, read on every call. */
  isOn: () => boolean
  /** The wiki's answer for one name (raw JSON), or null on a network error. */
  fetchDrops: (npc: string) => Promise<unknown>
  /** Why the wiki cannot be asked now (no key, or a refused one), or null (wikiKey.ts). Asks nothing. */
  readMiss?: () => Promise<WikiReadMiss | null>
  /**
   * The data pack's copy for the folded names and the page's zone (main/observedDrops.ts), answered while the switch
   * is off or the wiki unreachable; null when the pack has nothing for them. Local: asks nothing.
   */
  pack?: (names: readonly string[], zone: string | undefined) => WikiDropsPack | null
  now?: () => number
}

export interface WikiDrops {
  /** `names`: the mob's name and its wiki page title; `zone`: the page's zone field, which picks
   *  the rows that count (shared/wikiDrops.ts). Both arrive from a renderer and are checked here. */
  read(names: readonly unknown[], zone?: unknown): Promise<WikiDropsReply>
}

function loadCache(file: string | null): Map<string, CacheEntry> {
  const out = new Map<string, CacheEntry>()
  if (file === null) return out
  try {
    const j = JSON.parse(readFileSync(file, 'utf8')) as { v?: unknown; entries?: Record<string, unknown> }
    if (j.v !== 1 || j.entries === null || typeof j.entries !== 'object') return out
    for (const [name, e] of Object.entries(j.entries)) {
      const entry = e as { at?: unknown; rows?: unknown }
      if (typeof entry?.at !== 'number' || !Array.isArray(entry.rows)) continue
      // Re-validated through the same parser the wire goes through: a hand-edited file is data.
      const rows = parseWikiDrops({ eqldrops: { schemaVersion: 2, available: true, rows: entry.rows } })
      if (rows !== null) out.set(name, { at: entry.at, rows })
    }
  } catch {
    // Missing or torn: start empty, the next answer rewrites it.
  }
  return out
}

/** The names main will ask, folded the wiki's way and deduped; anything not a usable string is dropped. */
export function wikiDropsNames(names: readonly unknown[]): string[] {
  const out: string[] = []
  for (const n of names) {
    if (typeof n !== 'string' || n.length > WIKI_DROPS_NAME_MAX) continue
    const t = wikiNpcTitle(n)
    if (t !== '' && !out.includes(t)) out.push(t)
    if (out.length === WIKI_DROPS_MAX_NAMES) break
  }
  return out
}

export function createWikiDrops(deps: WikiDropsDeps): WikiDrops {
  const now = deps.now ?? Date.now
  const cache = loadCache(deps.file)
  const failedAt = new Map<string, number>()
  const inFlight = new Map<string, Promise<CacheEntry | null>>()

  function save(): void {
    if (deps.file === null) return
    const entries = [...cache].sort((a, b) => b[1].at - a[1].at).slice(0, WIKI_DROPS_CACHE_MAX)
    try {
      mkdirSync(dirname(deps.file), { recursive: true })
      const tmp = `${deps.file}.tmp`
      writeFileSync(tmp, JSON.stringify({ v: 1, entries: Object.fromEntries(entries) }), 'utf8')
      renameSync(tmp, deps.file)
    } catch {
      // A cache that cannot be written costs a re-ask later, never a broken page.
    }
  }

  const keyMiss = (): Promise<WikiReadMiss | null> => deps.readMiss?.() ?? Promise.resolve(null)

  /** One name's answer: fresh cache, else one request (shared by every caller), else stale cache. */
  function one(name: string): Promise<CacheEntry | null> {
    const hit = cache.get(name)
    if (hit && now() - hit.at < WIKI_DROPS_TTL_MS) return Promise.resolve(hit)
    if (now() - (failedAt.get(name) ?? -Infinity) < WIKI_DROPS_RETRY_MS) return Promise.resolve(hit ?? null)
    const pending = inFlight.get(name)
    if (pending) return pending
    const run = deps
      .fetchDrops(name)
      .catch(() => null)
      .then(async (json) => {
        const rows = parseWikiDrops(json)
        if (rows === null) {
          // A key refused by this read is no failure of the name: a new key asks again at once.
          if ((await keyMiss()) === null) failedAt.set(name, now())
          return hit ?? null
        }
        const entry = { at: now(), rows }
        cache.set(name, entry)
        failedAt.delete(name)
        save()
        return entry
      })
      .finally(() => inFlight.delete(name))
    inFlight.set(name, run)
    return run
  }

  /** The pack's copy, or nothing; a pack that cannot be read never breaks the page. */
  function packFor(asked: readonly string[], pageZone: string | undefined): { pack?: WikiDropsPack } {
    if (asked.length === 0 || deps.pack === undefined) return {}
    try {
      const pack = deps.pack(asked, pageZone)
      return pack === null ? {} : { pack }
    } catch {
      return {}
    }
  }

  /** The figures of the entries kept or read. */
  function answerOf(got: readonly CacheEntry[], pageZone: string | undefined): WikiDropsReply {
    // The same entry can come back under both names (a page titled as the mob is named): keep one.
    const seen = new Set<string>()
    const rows: WikiDropRow[] = []
    for (const r of got.flatMap((a) => a.rows)) {
      const key = JSON.stringify([r.zone, r.npc, r.item, r.instance])
      if (seen.has(key)) continue
      seen.add(key)
      rows.push(r)
    }
    return { state: 'ok', shares: wikiDropShares(rows, pageZone), fetchedAt: Math.min(...got.map((a) => a.at)) }
  }

  /** The answer with no usable key, nothing asked: a day-fresh cache, else the pack's dated copy, else an older cache. */
  function readKeyless(asked: readonly string[], pageZone: string | undefined, why: WikiReadMiss): WikiDropsReply {
    const kept = asked.map((n) => cache.get(n)).filter((e): e is CacheEntry => e !== undefined)
    const fresh = kept.filter((e) => now() - e.at < WIKI_DROPS_TTL_MS)
    if (fresh.length > 0) return answerOf(fresh, pageZone)
    const pack = packFor(asked, pageZone)
    if (pack.pack === undefined && kept.length > 0) return answerOf(kept, pageZone)
    return { state: 'unavailable', why, ...pack }
  }

  async function read(names: readonly unknown[], zone?: unknown): Promise<WikiDropsReply> {
    const pageZone = typeof zone === 'string' && zone.length <= WIKI_DROPS_NAME_MAX ? zone : undefined
    const asked = wikiDropsNames(names)
    if (!deps.isOn()) return { state: 'off', ...packFor(asked, pageZone) }
    if (asked.length === 0) return { state: 'ok', shares: wikiDropShares([]), fetchedAt: now() }
    const miss = await keyMiss()
    if (miss !== null) return readKeyless(asked, pageZone, miss)
    const answers = await Promise.all(asked.map(one))
    const got = answers.filter((a): a is CacheEntry => a !== null)
    if (got.length > 0) return answerOf(got, pageZone)
    const why = await keyMiss()
    return { state: 'unavailable', ...(why === null ? {} : { why }), ...packFor(asked, pageZone) }
  }

  return { read }
}
