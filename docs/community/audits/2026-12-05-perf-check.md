# The drop upload's reads and saves: what froze main, and how to measure them (2026-12-05)

The owner asked: "do we have any performance hits from this or any other changes today?" The trunk cost the same as 0.1.64 in
every measure. The check did find the drop upload stalling main, **fixed the same day**. This page keeps why the upload works the
way it does, and the bench scripts. How to compare two versions: [the version benchmark](2026-12-06-version-benchmark.md).

## What was wrong, and the rule

- One step of the upload (read, build, filter, batch, save) held main 1.18 to 1.33 s, about every 30 s, and the card's status and
  title-bar item did the same again between batches. The read itself was 30 ms. **1.22 s was building every event again from the
  whole loot and kill history** (79,457 events: a sha256, the wiki titles and a size check each).
- Now `dropObs/eventCache.ts` keeps the events and adds only the rows a read brought, in slices of 4,000 rows; anything that breaks
  the prefix (an archive, a character switch, a new group member) is a full build. No read while no event cursor moved. A step takes
  38 to 119 ms, median 55.
- The state is three files (`dropObs/state.ts`): the whole file on a player's action and every 5,000 IDs, the delivered IDs
  appended, and a small step file. A batch writes 0.104 MB instead of 6.86, a save takes 2.1 to 2.7 ms instead of 13 to 14.
- The answers are held to the old full build by `tests/dropObsEventCache.test.mts` and `tests/dropObsStateFiles.test.mts`.

## Known and left

- The first build of a launch still reads the whole history once: about 1.3 s of work, in slices, after the first join of the loot
  archive (168 ms) and of progression and kills (54 ms), which any window's first Loot read pays too.
- The Spell sets palette's "All spells" list draws every spell, each with its hover card, unwindowed (`SpellSetPalette.tsx`). Not
  measured.

## Bench scripts

Kept as text: copy into a scratch folder and run with `node --import tsx <file> <repo> <perf dir>` (Node 24) on copies of the
owner's data. The perf dir holds `snap.json` (from `parity <log copy> --snapshots`; the copy is named
`eqlog_<Character>_<server>.<anything>.txt`), `logs/` with the log and its `companion-archive`, and `ud/wiki-observations.json`
with the password removed. Delete the copies afterwards.

- `dropBeforeAfter.mts <repo> <perf> full|cache`: a backlog drain, step 1 cold, then steps that add two loot rows and a kill, and
  steps that add nothing. It runs the reads back to back; in the app they are separate turns, so its "longest hold" is an upper
  bound.
- `dropSaves.mts`: 60 batches of saves on the real state, the whole file against the step file; and the filter of sent events.
- Main's worst lag in a running app: a 20 ms `setInterval` put in main through `app.evaluate`, recording how late each tick is,
  while real lines are appended to the log copy.

`dropBeforeAfter.mts`:

```ts
// A backlog drain on real data: step 1 cold, then steps that each add 2 loot rows and 1 kill (a moved
// cursor), and steps that add nothing. Main time per step = the synchronous work of a step; with the
// held build, the longest slice is what holds main. Usage: <repo> <perfDir> <mode: full|cache> [steps]
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
const [repo, perf, mode, stepsArg] = process.argv.slice(2)
const steps = Number(stepsArg ?? 8)
const imp = (p: string) => import(pathToFileURL(join(repo, p)).href)
const { createHistoryMerge, readHeadBytes } = await imp('src/main/logArchive/history.ts')
const ev = await imp('src/main/dropObs/events.ts')
const { killRows, killedMobKeys } = await imp('src/main/dropObs/killRows.ts')
const { createTitleResolver } = await imp('src/main/dropObs/titles.ts')
const { readyEvents } = await imp('src/main/dropObs/drain.ts')
const { saveState, loadState } = await imp('src/main/dropObs/state.ts')
const snap = JSON.parse(readFileSync(join(perf, 'snap.json'), 'utf8'))
const mod = (id: string) => snap.modules.find((m: any) => m.id === id).snapshot
const items = JSON.parse(readFileSync(join(repo, 'src/main/data/items.json'), 'utf8')).items
const mobs = JSON.parse(readFileSync(join(repo, 'src/renderer/src/data/eqlegends/mobs.json'), 'utf8')).mobs
const pages = JSON.parse(readFileSync(join(repo, 'src/main/data/wikiPages.json'), 'utf8')).pages
const titles = createTitleResolver({ items, mobs, zonePages: pages.filter((p: any) => Array.isArray(p.categories) && p.categories.includes('Zones')).map((p: any) => p.title) })
const state = loadState(join(perf, 'ud', 'wiki-observations.json'))
const history = createHistoryMerge({ on: () => true, dir: () => join(perf, 'logs', 'companion-archive'), attached: () => ({ character: 'drywrought_oggok', logPath: join(perf, 'logs', 'eqlog_Drywrought_oggok.txt') }), readHead: readHeadBytes, note: () => {} })
const liveLoot = mod('loot').state as any[]
const HOLD = steps * 2 + 2
let sliceStart = 0
let longest = 0
const pause = () => { longest = Math.max(longest, performance.now() - sliceStart); return new Promise<void>((r) => setImmediate(() => { sliceStart = performance.now(); r() })) }
const cache = mode === 'cache' ? (await imp('src/main/dropObs/eventCache.ts')).createEventCache(pause) : null
const ctx = { server: 'oggok', character: 'Drywrought', players: new Set(['drywrought']), titles, catalogVersion: 'everquest-companion-wiki/x' }
let killsAll: any[] | null = null
const out: string[] = []
for (let s = 0; s < steps; s++) {
  const add = s === 0 ? 0 : s % 2 === 1 ? 1 : 0 // odd steps: new loot and a kill; even steps: nothing new
  const shown = Math.min(liveLoot.length, liveLoot.length - HOLD + 2 * Math.ceil(s / 2))
  const seq = 1000 + Math.ceil(s / 2) // the cursor moves only when rows were added
  const text = JSON.stringify({ module: 'loot', seq, state: liveLoot.slice(0, shown) })
  sliceStart = performance.now(); longest = 0
  const T0 = performance.now()
  const parsed = JSON.parse(text)
  const rows = (history.mergeHistory('loot', seq, parsed.state) as any[]).filter((r) => r && typeof r.ts === 'number')
  const prog = JSON.parse(JSON.stringify(mod('progression'))); const kl = JSON.parse(JSON.stringify(mod('kills')))
  history.noteLiveProgression(prog.state)
  killsAll ??= killRows(history.mergeHistory('progression', 1, prog.state), killedMobKeys(history.mergeHistory('kills', 1, kl.state)))
  const kills = killsAll.slice(0, killsAll.length - HOLD / 2 + Math.ceil(s / 2))
  const c = { ...ctx, now: Date.now() }
  let events: any[]
  if (cache) events = await cache.events(rows, c, kills)
  else events = ev.obsEvents(rows, c, kills)
  const ready = readyEvents(state, events)
  ev.nextBatch(ready, 'everquest-companion/0.1.64', { events: 100, bytes: 262144, eventBytes: 4096 })
  saveState(join(perf, 'ud', 'bench-save.json'), state); saveState(join(perf, 'ud', 'bench-save.json'), state)
  const total = performance.now() - T0
  longest = Math.max(longest, performance.now() - sliceStart)
  out.push(`step ${s} ${s === 0 ? 'cold ' : add ? 'moved' : 'still'} events ${events.length} wall ${total.toFixed(0)} ms, longest hold ${longest.toFixed(0)} ms`)
}
console.log(mode, '\n' + out.join('\n'))
```

`dropSaves.mts`:

```ts
// The drain's saves and ready filter on the owner's real state (69,012 delivered IDs), old way vs new.
// Usage: <repo> <perfDir>
import { mkdtempSync, readFileSync, rmSync, statSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, perf] = process.argv.slice(2)
const imp = (p: string) => import(pathToFileURL(join(repo, p)).href)
const st = await imp('src/main/dropObs/state.ts')
const dr = await imp('src/main/dropObs/drain.ts')
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const real = st.loadState(join(perf, 'ud', 'wiki-observations.json'))
const ev = (n: number, i: number) => ({ id: `eqc-${(n * 1000 + i).toString(16).padStart(40, '0')}`, kind: 'loot', observedAt: '2026-12-05T11:00:00.000Z', server: 'oggok', zone: 'Befallen', zoneTitle: 'Befallen', npc: 'a decaying skeleton', npcTitle: 'A decaying skeleton', item: 'Bone Chips', itemTitle: 'Bone Chips', quantity: 1, instance: 'normal', sourceKind: 'explicit-corpse', catalogVersion: 'everquest-companion-wiki/2026-12-05T00:00:00Z' })
function run(way: 'old' | 'new', batches: number) {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-saves-'))
  const file = join(dir, 'wiki-observations.json')
  const s = { ...real, delivered: [...real.delivered], kept: { ...real.kept } }
  let mark = st.saveState(file, s)
  let bytes = 0
  const times: number[] = []
  const size = (p: string) => (existsSync(p) ? statSync(p).size : 0)
  const step = join(dir, 'wiki-observations.step.json'), side = join(dir, 'wiki-observations.delivered.txt')
  for (let b = 0; b < batches; b++) {
    const events = Array.from({ length: 100 }, (_, i) => ev(b, i))
    s.inFlight = { schemaVersion: 1, batchId: `eqcb-${b}`, clientVersion: 'v', events }
    s.lastSubmitAt = Date.now()
    for (const phase of [0, 1]) {
      if (phase === 1) { s.delivered.push(...events.map((e) => e.id)); s.inFlight = null; s.lastSuccessAt = Date.now() }
      const sideBefore = size(side)
      const t = performance.now()
      if (way === 'old') { st.saveState(file, s); bytes += size(file) }
      else {
        const before = mark.base
        mark = st.saveStep(file, s, mark)
        bytes += mark.base !== before ? size(file) : size(step) + Math.max(0, size(side) - sideBefore)
      }
      times.push(performance.now() - t)
    }
  }
  rmSync(dir, { recursive: true, force: true })
  return { median: med(times), max: Math.max(...times), mbPerBatch: bytes / batches / 1e6 }
}
for (let r = 0; r < 3; r++) {
  const o = run('old', 60), n = run('new', 60)
  console.log(`run ${r}: save old median ${o.median.toFixed(1)} ms max ${o.max.toFixed(0)}, ${o.mbPerBatch.toFixed(2)} MB/batch | new median ${n.median.toFixed(2)} ms max ${n.max.toFixed(0)}, ${n.mbPerBatch.toFixed(3)} MB/batch`)
}
// readyEvents: a fresh set every call (old) vs the held one (new), over 79k events.
const events = Array.from({ length: 79_457 }, (_, i) => ({ id: i < real.delivered.length ? real.delivered[i] : `eqc-new${i}` }))
const oldReady = (s: any, evs: any[]) => { const booked = new Set([...s.delivered, ...Object.keys(s.kept)]); const inFlight = new Set(s.inFlight?.events.map((e: any) => e.id) ?? []); return evs.filter((e) => !booked.has(e.id) && !inFlight.has(e.id)) }
const s2 = { ...real, delivered: [...real.delivered] }
for (let r = 0; r < 3; r++) {
  const a: number[] = [], b: number[] = []
  for (let i = 0; i < 7; i++) { let t = performance.now(); oldReady(s2, events); a.push(performance.now() - t); s2.delivered.push(`eqc-x${r}-${i}`); t = performance.now(); dr.readyEvents(s2, events); b.push(performance.now() - t) }
  console.log(`run ${r}: readyEvents old median ${med(a).toFixed(1)} ms | new median ${med(b).toFixed(1)} ms (first ${b[0].toFixed(1)})`)
}
```
