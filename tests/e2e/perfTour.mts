/**
 * perfTour.mts — THE VERSION BENCHMARK (2026-12-06, docs/community/audits/2026-12-06-version-benchmark.md).
 * A DIAGNOSTIC, NOT A SPEC: no `.e2e.` in the name, so `run-all.mts` never picks it up.
 *
 * Owner: "I need a BEFORE and AFTER stats for the last 5 versions of the app ... go to each page
 * after loading and click to see how long it takes to load ... compare RELEASE mode performance".
 *
 *   build   --trees <dir,dir,...> --target-dir <scratch folder> [--reuse-engine]
 *           Each tree's release build (perfTourBuild.mts): electron-vite build into <tree>/out,
 *           cargo build --release -p engined, the binary copied beside it; launched from the tree root.
 *   run     --versions <label=dir,label=dir,...> --install <staged install> --logs <pristine Logs>
 *           --out <results dir> [--runs 3] [--idle 120] [--settle 10] [--passes 2]
 *           Rounds of every version, the order rotated each round so drift lands on all of them.
 *           One JSON per launch in --out. `--warmup <label>` instead makes one launch of that version
 *           and keeps the Logs it leaves as `<logs>-<label>` (an archive refreshed for a version that
 *           captures a module the owner's segments lack), which later runs of it start from.
 *   report  --out <results dir> --after <label> --base <label,label> [--md <file>]  (perfTourReport.mts)
 *
 *   Options of `run` added for the "Needed here" launch check (2026-12-22, docs/community/audits/
 *   2026-12-22-needed-here-launch.md): `--store <label=file.json,...>` writes that JSON as the label's
 *   seeded store (in place of the Keep-log-history seed), so ONE tree can run as two labels (a card on
 *   and off); `--passes 0` skips the tab tour; `--zone-line "<text>"` appends `[<now>] <text>` to the
 *   staged live log after the settle and times the Overview's answer (`zoneChange`). Every launch also
 *   records `marks` (the Overview's first content, hydration's end, the Needed here card shown and
 *   ready, on the harness clock) and the main and renderer memory at settled.
 *
 * ONE LAUNCH: the staged install's `Logs` is replaced by a fresh copy of the pristine one (the live
 * log and its `companion-archive`), a fresh userData is seeded with Keep log history on and nothing
 * else, and the version's build is launched hidden (EQ_E2E: no window takes the screen, no single
 * instance lock, no sound pack download; the updater never runs unpackaged; uploads start off in a
 * fresh userData). Network is blocked three ways: Chromium's `--proxy-server` to a dead port, the
 * proxy variables for Node, and main's `fetch` replaced by a stub that counts and refuses.
 * Timeline (harness clock from just before the launch): window, bridge, engine ready, fold landed,
 * serving, Overview ready; the engine's own scan time; the startup profile; then the tab tour
 * (perfTourSteps.mts) and an idle stretch with per-process CPU, memory, I/O and files written.
 * Every process it reads or stops descends from its own launch.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { sleep } from './appHarness.mjs'
import { launchApp, mainWindow, makeUserData, removeUserData } from './appWindow.mjs'
import { treeCounters, watchWrites, type TreeProc } from './resourceProbeSignals.mjs'
import { buildTree, treeBuild, treeVersion } from './perfTourBuild.mjs'
import { measureStop, tour } from './perfTourSteps.mjs'
import { writeReport } from './perfTourReport.mjs'

const arg = (name: string, fallback = ''): string => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback
}

const NET_ARGS = ['--proxy-server=http://127.0.0.1:9']
const NET_ENV = { HTTP_PROXY: 'http://127.0.0.1:9', HTTPS_PROXY: 'http://127.0.0.1:9', NODE_USE_ENV_PROXY: '1' }

/** What the app printed, and WHEN each sentence first arrived (ms on the harness clock). */
const SAYS = {
  engineReady: /data-server engine ready: pid (\d+)/,
  spellDb: /ingest: spell db ready in (\d+) ms/,
  foldLanded: /fold landed: (\d+) events/,
  serving: /data-server serving: /,
  archiveRefresh: /automatic refresh of/
} as const
type Say = keyof typeof SAYS

function timedTap(app: ElectronApplication, t0: number): { at: Partial<Record<Say, number>>; value: Partial<Record<Say, number>> } {
  const at: Partial<Record<Say, number>> = {}
  const value: Partial<Record<Say, number>> = {}
  let buf = ''
  const on = (b: Buffer): void => {
    buf = (buf + b.toString()).slice(-262_144)
    for (const k of Object.keys(SAYS) as Say[]) {
      if (at[k] !== undefined) continue
      const m = SAYS[k].exec(buf)
      if (!m) continue
      at[k] = Date.now() - t0
      if (m[1] !== undefined) value[k] = Number(m[1])
    }
  }
  app.process().stdout?.on('data', on)
  app.process().stderr?.on('data', on)
  return { at, value }
}

/** Main's `fetch`, replaced by a stub that records the URL and refuses. */
async function blockMainFetch(app: ElectronApplication): Promise<void> {
  await app.evaluate(() => {
    const g = globalThis as unknown as { fetch: unknown; __perfTourBlocked: string[] }
    g.__perfTourBlocked = []
    g.fetch = (input: unknown): Promise<never> => {
      g.__perfTourBlocked.push(String(input))
      return Promise.reject(new Error('perfTour: network blocked'))
    }
  })
}

/** The engine's own bill for this attach: scan time, spell DB time, bytes read. */
interface FoldCost { scanMs: number; spellDbMs: number | null; scanBytes: number | null; startedAt: number | null }

function foldCost(page: Page): Promise<FoldCost | null> {
  type Sample = { ts?: number; engine?: { uptimeMs?: number; ingest?: { scanMs?: number; spellDbMs?: number; scanBytes?: number } } | null } | null
  interface Bridge { onEnginePerf?: (cb: (s: Sample) => void) => () => void; watchEnginePerf: (open: boolean) => Promise<void> }
  return page.evaluate(
    () =>
      new Promise<FoldCost | null>((resolve) => {
        const eq = (window as unknown as { eq: Bridge }).eq
        if (eq.onEnginePerf === undefined) {
          resolve(null)
          return
        }
        // No arrow as an object literal's property here: tsx names it through `__name`, which the page lacks.
        const st: { off: (() => void) | null } = { off: null }
        const timer = setTimeout(() => {
          st.off?.()
          void eq.watchEnginePerf(false)
          resolve(null)
        }, 20_000)
        st.off = eq.onEnginePerf((s) => {
          const ing = s?.engine?.ingest
          if (ing?.scanMs === undefined) return
          clearTimeout(timer)
          st.off?.()
          void eq.watchEnginePerf(false)
          const up = s?.engine?.uptimeMs
          resolve({ scanMs: ing.scanMs, spellDbMs: ing.spellDbMs ?? null, scanBytes: ing.scanBytes ?? null, startedAt: up !== undefined && s?.ts !== undefined ? s.ts - up : null })
        })
        void eq.watchEnginePerf(true)
      })
  )
}

function startupPhases(page: Page): Promise<Record<string, number>> {
  return page
    .evaluate(async () => {
      const eq = (window as unknown as { eq: { getStartupProfile: () => Promise<{ phases: { phase: string; atMs: number }[] }> } }).eq
      const p = await eq.getStartupProfile()
      return Object.fromEntries(p.phases.map((x) => [x.phase, Math.round(x.atMs)]))
    })
    .catch(() => ({}))
}

/** Every window of this launch by kind (main window, each overlay, the cursor ring). */
function windowKinds(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => {
      const url = w.webContents.getURL()
      return /cursor\.html/.test(url) ? 'cursor' : (/[?&]kind=([^&]+)/.exec(url)?.[1] ?? 'main-window')
    })
  )
}

interface ProcRow { type: string; count: number; cpuPct: number; wsMb: number; writeMb: number; peakMb: number }

/** Per process kind over the idle stretch: CPU % of one core, working set at its end, I/O written. */
function idleRows(c0: Map<number, TreeProc>, c1: Map<number, TreeProc>, secs: number): ProcRow[] {
  const rows = new Map<string, ProcRow>()
  for (const [pid, b] of c1) {
    const a = c0.get(pid)
    const r = rows.get(b.type) ?? { type: b.type, count: 0, cpuPct: 0, wsMb: 0, writeMb: 0, peakMb: 0 }
    r.count += 1
    r.cpuPct += a ? (100 * (b.cpu - a.cpu)) / secs : 0
    r.writeMb += a ? (b.wbytes - a.wbytes) / 1048576 : 0
    r.wsMb += b.ws / 1048576
    r.peakMb = Math.max(r.peakMb, b.peakWs / 1048576)
    rows.set(b.type, r)
  }
  return [...rows.values()]
}

function gameRunning(): boolean {
  const out = spawnSync('tasklist', ['/FI', 'IMAGENAME eq eqgame.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true }).stdout
  return /eqgame\.exe/i.test(out)
}

/**
 * Replace the staged install's Logs with a fresh copy of the pristine one, its archive segments
 * stamped as written by `version`. The owner's segments carry the version that last wrote them, and
 * a launch of any other version refolds every one of them (`refreshLackingHistories`, once per
 * update). Stamped, each version meets its archive as it does from its second launch on: the steady
 * state. A refresh that still runs (the version captures a module the segments lack) shows as
 * `archiveRefresh`; for such a version, `<logs>-<label>` (when it exists) is used instead: the pristine
 * Logs after one warm-up launch of that version refreshed them (`--warmup <label>`).
 */
async function freshLogs(install: string, pristine: string, version: string): Promise<void> {
  const logs = join(install, 'Logs')
  await removeUserData(logs, 20, 500)
  if (existsSync(logs)) throw new Error(`perfTour: could not clear ${logs}`)
  cpSync(pristine, logs, { recursive: true })
  const dir = join(logs, 'companion-archive')
  for (const f of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.segment.json')) : []) {
    const seg = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>
    if (seg.producedBy === undefined) continue
    writeFileSync(join(dir, f), JSON.stringify({ ...seg, producedBy: { app: version, engine: version, rereadEpoch: 1_000 }, extrasTriedBy: version, learnedTriedBy: version, extrasTriedEpoch: 1_000, learnedTriedEpoch: 1_000 }))
  }
}

/** A userData holding only the one setting the owner runs with: Keep log history on; or `store`, when given. */
function seededUserData(store?: string): string {
  const ud = makeUserData()
  const seed = store !== undefined ? readFileSync(store, 'utf8') : JSON.stringify({ byCharacter: {}, logArchive: { enabled: true } })
  writeFileSync(join(ud, 'everquest-companion-progress.json'), seed)
  return ud
}

/** Epoch ms when the Overview first showed each state; set in the page from the bridge on. */
type Marks = Partial<Record<'content' | 'hydrated' | 'hereShown' | 'hereReady', number>>

function watchMarks(page: Page): Promise<void> {
  return page
    .evaluate(() => {
      const w = window as unknown as { __perfMarks?: Record<string, number> }
      const m: Record<string, number> = {}
      w.__perfMarks = m
      const t0 = Date.now()
      const iv = setInterval(() => {
        const now = Date.now()
        if (m.content === undefined && document.querySelector('[data-testid="app-content"] *') !== null) m.content = now
        const grid = document.querySelector('[data-testid="overview-grid"]')
        if (m.hydrated === undefined && grid !== null && document.querySelector('[data-testid="overview-hydrating"]') === null) m.hydrated = now
        if (m.hereShown === undefined && document.querySelector('[data-testid="overview-needed-here"]') !== null) m.hereShown = now
        const body = document.querySelector('[data-testid="needed-here-body"]')
        if (m.hereReady === undefined && body !== null && !/Reading what your plans/.test(body.textContent ?? '')) m.hereReady = now
        if (now - t0 > 600_000) clearInterval(iv)
      }, 8)
    })
    .catch(() => undefined)
}

async function readMarks(page: Page, t0: number): Promise<Marks> {
  const m = await page.evaluate(() => (window as unknown as { __perfMarks?: Record<string, number> }).__perfMarks ?? {}).catch(() => ({}))
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v - t0])) as Marks
}

/** The staged install's live log: its largest `eqlog_*.txt`. */
function liveLog(install: string): string {
  const dir = join(install, 'Logs')
  const logs = readdirSync(dir).filter((n) => /^eqlog_.*\.txt$/.test(n)).map((n) => join(dir, n))
  return logs.sort((a, b) => statSync(b).size - statSync(a).size)[0]
}

/** `[Tue Dec 22 17:00:00 2026]`, the log's own stamp. */
function logStamp(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  const day = d.toLocaleString('en-US', { weekday: 'short' })
  const mon = d.toLocaleString('en-US', { month: 'short' })
  return `[${day} ${mon} ${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${String(d.getFullYear())}]`
}

/**
 * Append `line` to the live log and time the Overview's answer: with the card on, from the append to the last
 * change of the card once it names the new zone and is no longer reading (300 ms quiet); with it off, a fixed
 * window. Renderer and main CPU seconds and the main window's long tasks over the same stretch.
 */
async function zoneChange(page: Page, install: string, line: string, rootPid: number): Promise<Record<string, number | boolean | null>> {
  const before = await page.evaluate(() => document.querySelector('[data-testid="needed-here-body"]')?.getAttribute('data-zone') ?? null)
  const c0 = treeCounters(rootPid)
  const at = Date.now()
  appendFileSync(liveLog(install), `${logStamp(new Date())} ${line}\r\n`)
  const answered = await page.evaluate(
    (a) =>
      new Promise<{ ms: number | null; capped: boolean }>((resolve) => {
        if (a.before === null) {
          setTimeout(() => {
            resolve({ ms: null, capped: false })
          }, 5000)
          return
        }
        const st = { last: Date.now(), seen: false }
        const mo = new MutationObserver(() => {
          st.last = Date.now()
        })
        mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
        const iv = setInterval(() => {
          const now = Date.now()
          const body = document.querySelector('[data-testid="needed-here-body"]')
          const zone = body?.getAttribute('data-zone') ?? null
          if (!st.seen && zone !== null && zone !== a.before && !/Reading what your plans/.test(body?.textContent ?? '')) st.seen = true
          const capped = now - a.at > 30_000
          if (!capped && (!st.seen || now - st.last < 300)) return
          clearInterval(iv)
          mo.disconnect()
          resolve({ ms: st.seen ? st.last - a.at : null, capped })
        }, 8)
      }),
    { before, at }
  )
  const end = Date.now()
  await sleep(Math.max(0, at + 5000 - end))
  const c1 = treeCounters(rootPid)
  const cpu = (type: string): number => Math.round(100 * [...c1].filter(([, p]) => p.type === type).reduce((n, [pid, p]) => n + p.cpu - (c0.get(pid)?.cpu ?? p.cpu), 0)) / 100
  const blocked = await blockedBetween(page, at, at + 5000)
  return { zoneBefore: before === null ? null : 1, answerMs: answered.ms, capped: answered.capped, cpu5sRendererS: cpu('renderer'), cpu5sMainS: cpu('main'), blocked5s: blocked.sum, longest5s: blocked.longest }
}

function readJson(path: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

/** Quit, bounded; a launch that will not quit has its OWN process tree killed (never anyone else's). */
async function quit(app: ElectronApplication, rootPid: number | null): Promise<void> {
  const closed = await Promise.race([app.close().then(() => true).catch(() => true), sleep(30_000).then(() => false)])
  if (!closed && rootPid !== null) spawnSync('taskkill', ['/PID', String(rootPid), '/T', '/F'], { windowsHide: true })
}

interface Version { label: string; tree: string }

/**
 * The main window's long tasks (over 50 ms), each as [epoch ms start, ms], from the bridge on (perf fixes,
 * 2026-12-06: the benchmark's profile found the window held for seconds after the engine served).
 */
async function watchLongTasks(page: Page): Promise<void> {
  await page
    .evaluate(() => {
      const w = window as unknown as { __perfLongTasks?: number[][] }
      w.__perfLongTasks = []
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) w.__perfLongTasks?.push([performance.timeOrigin + e.startTime, e.duration])
      }).observe({ type: 'longtask', buffered: true })
    })
    .catch(() => undefined)
}

/** Long-task ms in [from, to] (epoch ms), summed, and the longest one. */
async function blockedBetween(page: Page, from: number, to: number): Promise<{ sum: number; longest: number; count: number }> {
  const tasks = await page.evaluate(() => (window as unknown as { __perfLongTasks?: number[][] }).__perfLongTasks ?? []).catch(() => [] as number[][])
  const inside = tasks.filter(([start]) => start >= from && start <= to)
  return { sum: Math.round(inside.reduce((n, [, d]) => n + d, 0)), longest: Math.round(Math.max(0, ...inside.map(([, d]) => d))), count: inside.length }
}

/** The launch's timeline up to Overview ready, plus the engine's own costs. */
async function timeline(app: ElectronApplication, t0: number): Promise<{ page: Page; launch: Record<string, number | null>; says: ReturnType<typeof timedTap> }> {
  const says = timedTap(app, t0)
  const launched = Date.now() - t0
  await blockMainFetch(app)
  await app.firstWindow({ timeout: 120_000 })
  const firstWindow = Date.now() - t0
  const page = await mainWindow(app, 120_000)
  const bridge = Date.now() - t0
  await watchLongTasks(page)
  await watchMarks(page)
  const m = await measureStop(page, null, 0, 300_000)
  let overviewReady = bridge + (m?.ms ?? 0)
  const deadline = Date.now() + 300_000
  while (says.at.serving === undefined && Date.now() < deadline) await sleep(250)
  // A screen that read as ready before the engine served is measured again from the serving line.
  const early = says.at.serving !== undefined && overviewReady < says.at.serving
  if (early) {
    const from = Date.now() - t0
    overviewReady = from + ((await measureStop(page, null, 0, 120_000))?.ms ?? 0)
  }
  return { page, says, launch: { launched, firstWindow, bridge, overviewReady, overviewEarly: early ? 1 : 0, overviewCapped: m?.capped ? 1 : 0 } }
}

interface RunOpts { install: string; logs: string; idle: number; settle: number; passes: number; stores: Map<string, string>; zoneLine: string }

async function runOnce(v: Version, round: number, opts: RunOpts): Promise<Record<string, unknown>> {
  const own = `${opts.logs}-${v.label}`
  await freshLogs(opts.install, existsSync(own) ? own : opts.logs, treeVersion(v.tree))
  const userData = seededUserData(opts.stores.get(v.label))
  const b = treeBuild(v.tree)
  const game = gameRunning()
  const t0 = Date.now()
  const launched = await launchApp({ userData, installDir: opts.install, cwd: v.tree, entry: b.entry, engineBin: b.engineBin, extraArgs: NET_ARGS, env: NET_ENV })
  const { app } = launched
  let rootPid: number | null = null
  try {
    rootPid = await app.evaluate(() => process.pid)
    const { page, says, launch } = await timeline(app, t0)
    const fold = await foldCost(page).catch(() => null)
    const phases = await startupPhases(page)
    await sleep(opts.settle * 1000)
    const servingAt = t0 + (says.at.serving ?? 0)
    const toOverview = await blockedBetween(page, servingAt, t0 + (launch.overviewReady ?? 0))
    const toSettled = await blockedBetween(page, servingAt, Date.now())
    // CPU seconds per process type from launch to here (every process began with this launch). The
    // long-task count misses work cut into many tasks under 50 ms each, which this does not.
    const settled = treeCounters(rootPid)
    const cpuOf = (type: string): number => Math.round(100 * [...settled.values()].filter((p) => p.type === type).reduce((n, p) => n + p.cpu, 0)) / 100
    const wsOf = (type: string): number => Math.round([...settled.values()].filter((p) => p.type === type).reduce((n, p) => n + p.ws, 0) / 1048576)
    const heapMb = await page.evaluate(() => Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1048576)).catch(() => null)
    const marks = await readMarks(page, t0)
    Object.assign(launch, {
      ...Object.fromEntries(Object.entries(marks).map(([k, val]) => [`mark_${k}`, val])),
      wsSettledRendererMb: wsOf('renderer'),
      wsSettledMainMb: wsOf('main'),
      rendererHeapMb: heapMb,
      cpuToSettledRendererS: cpuOf('renderer'),
      cpuToSettledMainS: cpuOf('main'),
      blockedServingToOverview: toOverview.sum,
      blockedAfterServing: toSettled.sum,
      longestTaskAfterServing: toSettled.longest,
      longTasksAfterServing: toSettled.count
    })
    const zone = opts.zoneLine !== '' ? await zoneChange(page, opts.install, opts.zoneLine, rootPid) : null
    const tourStart = Date.now()
    const walked = await tour(page, opts.passes)
    const tourMs = Date.now() - tourStart
    const windows = await windowKinds(app)
    const c0 = treeCounters(rootPid)
    const began = Date.now()
    const { files } = await watchWrites([userData, opts.install], () => sleep(opts.idle * 1000))
    const secs = (Date.now() - began) / 1000
    const c1 = treeCounters(rootPid)
    const blocked = await app.evaluate(() => (globalThis as unknown as { __perfTourBlocked?: string[] }).__perfTourBlocked ?? [])
    const engineRows = [...c1.values()].filter((p) => p.type === 'engine')
    return {
      label: v.label, round, tree: v.tree, build: readJson(join(v.tree, 'out', 'perf-build.json')), startedAt: new Date(t0).toISOString(), gameRunning: game,
      launch: { ...launch, ...says.at, engineStarted: fold !== null && fold.startedAt !== null ? fold.startedAt - t0 : null }, foldEvents: says.value.foldLanded ?? null, spellDbSaid: says.value.spellDb ?? null, fold,
      enginePeakMb: Math.max(0, ...engineRows.map((p) => p.peakWs / 1048576)), phases,
      zoneChange: zone, tour: walked, tourMs, windows, idleSecs: secs, idle: idleRows(c0, c1, secs),
      filesWritten: [...files].map(([p, f]) => ({ path: p.replace(userData, '<userData>').replace(opts.install, '<install>'), ...f })),
      blockedFetches: blocked
    }
  } finally {
    await quit(app, rootPid)
    await sleep(3000)
    const store = readJson(join(userData, 'everquest-companion-progress.json'))
    const obs = readJson(join(userData, 'wiki-observations.json'))
    console.log(`perfTour: ${v.label} round ${String(round)}: archive on=${String((store?.logArchive as { enabled?: boolean } | undefined)?.enabled)}, uploads on=${String(obs?.enabled ?? false)}`)
    await removeUserData(userData)
  }
}

async function runAll(): Promise<void> {
  const versions: Version[] = arg('versions').split(',').filter(Boolean).map((s) => {
    const [label, tree] = s.split('=')
    return { label, tree }
  })
  const out = arg('out')
  const stores = new Map(arg('store').split(',').filter(Boolean).map((s) => s.split('=') as [string, string]))
  const opts: RunOpts = { install: arg('install'), logs: arg('logs'), idle: Number(arg('idle', '120')), settle: Number(arg('settle', '10')), passes: Number(arg('passes', '2')), stores, zoneLine: arg('zone-line') }
  if (versions.length === 0 || out === '' || opts.install === '' || opts.logs === '') throw new Error('perfTour run: --versions, --out, --install and --logs are required')
  mkdirSync(out, { recursive: true })
  const warm = versions.find((v) => v.label === arg('warmup'))
  if (warm !== undefined) {
    // One launch that refreshes the archive for this version, kept as its own pristine Logs.
    await runOnce(warm, 0, opts)
    cpSync(join(opts.install, 'Logs'), `${opts.logs}-${warm.label}`, { recursive: true })
    return
  }
  const runs = Number(arg('runs', '3'))
  for (let round = 1; round <= runs; round++) {
    const order = versions.map((_, i) => versions[(i + round - 1) % versions.length])
    for (const v of order) {
      const file = join(out, `${v.label}-run${String(round)}.json`)
      if (existsSync(file)) continue
      console.log(`perfTour: ${v.label} round ${String(round)} (${new Date().toISOString()})`)
      try {
        const rec = await runOnce(v, round, opts)
        writeFileSync(file, JSON.stringify(rec, null, 1))
        const launch = rec.launch as Record<string, number | undefined>
        console.log(`perfTour: ${v.label} round ${String(round)} marks ${JSON.stringify(Object.fromEntries(Object.entries(launch).filter(([k]) => k.startsWith('mark_') || k.startsWith('ws') || k === 'rendererHeapMb')))} zone ${JSON.stringify(rec.zoneChange)}`)
        console.log(`perfTour: ${v.label} round ${String(round)} done: serving ${String(launch.serving)} ms, overview ${String(launch.overviewReady)} ms, renderer CPU to settled ${String(launch.cpuToSettledRendererS)} s, main ${String(launch.cpuToSettledMainS)} s, blocked after serving ${String(launch.blockedAfterServing)} ms (to overview ${String(launch.blockedServingToOverview)}, longest ${String(launch.longestTaskAfterServing)}), tour ${String(rec.tourMs)} ms`)
      } catch (err) {
        console.log(`perfTour: ${v.label} round ${String(round)} FAILED: ${String(err)}`)
        writeFileSync(join(out, `${v.label}-run${String(round)}.failed.txt`), String(err instanceof Error ? err.stack : err))
      }
    }
  }
}

const mode = process.argv[2]
if (mode === 'build') {
  for (const tree of arg('trees').split(',').filter(Boolean)) {
    try {
      buildTree(tree, arg('target-dir'), process.argv.includes('--reuse-engine'))
    } catch (err) {
      console.log(`perfTour build: ${tree} FAILED: ${String(err)}`)
    }
  }
} else if (mode === 'run') {
  await runAll()
} else if (mode === 'report') {
  writeReport(arg('out'), arg('after'), arg('base').split(',').filter(Boolean), arg('md'))
} else {
  console.log('usage: perfTour.mts build|run|report (see the header)')
}
