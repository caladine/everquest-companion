// scripts/community/dev-route.mts — regenerate the Leveling guide's developer route
// (src/renderer/src/data/levelingDevRoute.json) from the developer's own logs, with the app's own
// code, so "Developer's route" and "My log" share one method (owner, 2026-11-29: "lower level
// stuff should match exactly").
//
//   node --max-old-space-size=8192 --import tsx scripts/community/dev-route.mts \
//     --parity engine/target/release/parity.exe --scratch <scratch dir> \
//     [--out src/renderer/src/data/levelingDevRoute.json] [--cache <dir>] [--full] [--jobs <n>] \
//     <log> [<log> ...]
//
// <log>: the character's archived `eqlog_<Char>_<server>_<from>_to_<to>.log.gz` files and its live
// `eqlog_<Char>_<server>.txt`, oldest first, read-only (one character only: no alts). The logs are
// streamed into pieces, each folded by the engine (`parity --snapshots`), and the pieces are joined by
// the app's archive merge rules (devRouteLib.mts) and read by the app's own `guideFromLog` at base rate,
// as My log is. The JSON holds final rates only: no character name, no timestamps per row, no wishlist.
//
// FORWARD ONLY (owner, 2026-12-28: "We should only be doing forward / delta. We should not be calculating
// again and again my old paths"). The counted total is kept in `--cache` (`route.json`); a run adds the
// play since then, up to the last ding, reincarnation or own /who (devRouteCount.mts says why there), and
// refuses to write if a counted row would shrink or go (devRouteState.mts). Everything is counted again
// only with `--full`, or when the core formula's number changed (`ROUTE_RULES`): the run says so first.
//
// THE FOLDS ARE KEPT TOO (owner, 2026-12-15: "the ONLY time we need to recalculate is if we changed a core
// formula"): each piece's fold is in `--cache` (default `%LOCALAPPDATA%/everquest-companion-dev-route/
// <Char>_<server>`, outside the repo: it is the owner's play) with a cursor per log file, so a run reads
// only the log written since the last one (devRouteSplit.mts). They are the starting state of new play:
// the level, the reincarnations, the prices. When the engine's FORMULA sources, the piece rules or the time
// zone changed, the logs are read again for that state, and the run says so; counted play stays as it is.
// `--jobs` folds that many pieces at once (default 4, each engine at below-normal priority).

import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { constants, homedir, setPriority } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { countOn, pendingHours, ROUTE_RULES, rowsOf, type RouteTotal } from './devRouteCount.mjs'
import { joinPieces, type FoldedPiece } from './devRouteLib.mjs'
import { readCursor, splitAndFold } from './devRouteSplit.mjs'
import { readTotal, saveRoute, totalPath } from './devRouteState.mjs'
import { engineFormula } from './parityFormula.mjs'

/** The engine sources that turn a log line into the three folded states the route reads (progression,
 *  leveling, loot): the parser, the event plumbing, those modules, parity itself, the lock file and
 *  toolchain, and the game's own message table. Not the wiki data the binary embeds (spells, items,
 *  mobs: it changes with every delta, and the route reads none of it but the parser's spell table);
 *  the probe (devRouteSplit.mts) folds one kept piece again on every run and drops the cache if it
 *  differs. A path ending in `/` or a stem covers every input under or starting with it. */
const FORMULA = [
  'engine/crates/eqlog/',
  // The whole fold crate (review 2026-12-16): a hand list missed loot_place.rs, crawl_kills.rs,
  // message_overlay.rs, persist.rs and announce.rs, so a change there would have reused stale folds.
  // Any fold change now costs one full run (~30 s), never a wrong route.
  'engine/crates/fold/src/',
  'engine/crates/parity/',
  'src/main/data/messageOverlay.baseline.json'
]

interface Args {
  parity: string
  scratch: string
  out: string
  cache: string | null
  full: boolean
  jobs: number
  logs: string[]
}

/** The flags that take a value, and where each goes. */
const VALUE_FLAGS: Record<string, (a: Args, v: string) => void> = {
  '--parity': (a, v) => (a.parity = v),
  '--scratch': (a, v) => (a.scratch = v),
  '--out': (a, v) => (a.out = v),
  '--cache': (a, v) => (a.cache = v),
  '--jobs': (a, v) => (a.jobs = Math.max(1, Number(v) || 4))
}

function args(argv: string[]): Args {
  const a: Args = { parity: '', scratch: '', out: 'src/renderer/src/data/levelingDevRoute.json', cache: null, full: false, jobs: 4, logs: [] }
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i] ?? ''
    const set = VALUE_FLAGS[v]
    if (set !== undefined) set(a, argv[++i] ?? '')
    else if (v === '--full') a.full = true
    else a.logs.push(v)
  }
  if (a.parity === '' || a.scratch === '' || a.logs.length === 0) throw new Error('usage: dev-route.mts --parity <exe> --scratch <dir> [--out <json>] [--cache <dir>] [--full] [--jobs <n>] <log...>')
  return a
}

/** What the kept pieces depend on; another value reads every log again. */
function version(parity: string, who: string): string {
  const rules = readFileSync(fileURLToPath(new URL('./devRouteSplit.mts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  return createHash('sha256').update(JSON.stringify({ rules, who, tz, engine: engineFormula(parity, FORMULA) })).digest('hex')
}

/** One piece folded by the engine: the three states the route reads. */
function fold(parity: string, piece: string): Promise<FoldedPiece> {
  return new Promise((done, fail) => {
    const p = spawn(resolve(parity), [basename(piece), '--snapshots'], { cwd: dirname(piece), stdio: ['ignore', 'pipe', 'inherit'] })
    // below normal, as every hand-run job while the owner plays (WORKFLOW.md, Gate)
    try {
      if (p.pid !== undefined) setPriority(p.pid, constants.priority.PRIORITY_BELOW_NORMAL)
    } catch {
      // already gone: its exit code says how
    }
    const out: Buffer[] = []
    p.stdout.on('data', (b: Buffer) => out.push(b))
    p.on('error', fail)
    p.on('close', (code) => {
      if (code !== 0) {
        fail(new Error(`parity failed on ${piece}: ${String(code)}`))
        return
      }
      const all = JSON.parse(Buffer.concat(out).toString('utf8')) as { modules: Record<string, { id: string; snapshot: { state: unknown } }> }
      const m = new Map(Object.values(all.modules).map((x) => [x.id, x.snapshot.state]))
      const progression = m.get('progression') as { dropped?: number }
      // A piece whose columns hit a fold cap lost its oldest rows: lower PIECE_XP and rerun.
      if ((progression.dropped ?? 0) > 0) console.warn(`${basename(piece)}: ${String(progression.dropped)} rows aged out; lower PIECE_XP`)
      done({ progression, leveling: m.get('leveling'), loot: m.get('loot') })
    })
  })
}

const moment = (ts: number): string => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const secs = (t0: number): string => `${((performance.now() - t0) / 1000).toFixed(1)} s`

/** The total to carry on from, or null to count everything again; says why before a recount. */
function startingTotal(cache: string, full: boolean): RouteTotal | null {
  if (full) {
    console.log('RECOUNT: --full, every log is counted again')
    return null
  }
  const kept = readTotal(cache)
  if (kept === null) throw new Error(`no counted total at ${totalPath(cache)}: the first count is made on purpose, with --full`)
  if (kept.rules !== ROUTE_RULES) {
    console.log(`RECOUNT: the route's formula changed (ROUTE_RULES ${String(kept.rules)} to ${String(ROUTE_RULES)}), every log is counted again. It is not written if a counted row would shrink; --full allows that`)
    return null
  }
  return kept
}

async function main(): Promise<void> {
  const t0 = performance.now()
  const a = args(process.argv.slice(2))
  const who = /^eqlog_([^_]+_[^_.]+)/i.exec(basename(a.logs[0] ?? ''))?.[1] ?? 'Dev_server'
  const cache = a.cache ?? join(process.env.LOCALAPPDATA ?? join(homedir(), '.cache'), 'everquest-companion-dev-route', who)
  const prior = startingTotal(cache, a.full)
  const formula = version(a.parity, who)
  if (!a.full && existsSync(join(cache, 'cursor.json')) && readCursor(cache, formula) === null) {
    console.log('the engine, the piece rules or the time zone changed: the logs are read again for the starting state; counted play stays as it is')
  }
  const { pieces, stats } = await splitAndFold({ logs: a.logs, scratch: a.scratch, cache, version: formula, who, fold: (p) => fold(a.parity, p), full: a.full, jobs: a.jobs })
  const t1 = performance.now()
  const log = joinPieces(pieces)
  const total = countOn(log, prior)
  const lost = saveRoute({ cache, out: a.out, total, recount: a.full })
  const resumed = stats.resumed === null ? '' : `, ${stats.resumed[0]} resumed at byte ${String(stats.resumed[1])}`
  console.log(`read ${String(stats.files - stats.reused)} of ${String(stats.files)} logs (${(stats.bytesRead / 2 ** 20).toFixed(1)} MB${resumed}), folded ${String(stats.folded)} of ${String(stats.pieces)} pieces, probe ${stats.probe}: ${secs(t0)} (route ${secs(t1)})`)
  const since = prior === null ? 'everything' : prior.countedTo === total.countedTo ? 'nothing new' : `from ${moment(prior.countedTo)}`
  console.log(`counted ${since} to ${moment(total.countedTo)}; pending until the next ding or /who: ${pendingHours(log, total).toFixed(2)} active hours; left out in all, level not known: ${total.unknownHours.toFixed(2)} hours`)
  if (lost.length > 0) console.log(`the recount took back ${String(lost.length)} figures of the file before it`)
  const rows = rowsOf(total)
  console.log(`wrote ${a.out}: ${String(rows.levels.length)} level rows, ${String(rows.gold.length)} gold rows, ${String(rows.dc.length)} crawl zones`)
}

await main()
