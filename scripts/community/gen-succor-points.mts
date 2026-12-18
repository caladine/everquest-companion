// gen-succor-points.mts — writes src/shared/succorPoints.json: each zone's succor point (where Pick Difficulty and
// Succor/Evacuate put you), read from the wiki zone pages in the page cache (shared/succor.ts has the rule and the
// source). Offline: it reads scripts/sources/cache/pages only, never the wiki.
//
// Re-run after a wiki delta (tests/succor.test.mts fails while the committed file differs from the cache):
//   node --import tsx scripts/community/gen-succor-points.mts [--maps "<EQ install>/maps"]
// With --maps it also checks each point against its zone's map files (read only, nothing of them is written):
// a point outside the drawn extent is printed, so a wiki typo shows before it ships. Every entry left out (no
// numbers, a zone the app's table lacks) is printed too.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSuccor, succorSpot, type SuccorBuild } from '../../src/shared/succor'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const CACHE = join(ROOT, 'scripts/sources/cache/pages')
const OUT = join(ROOT, 'src/shared/succorPoints.json')

/** The page cache's pages, in page-id order (the list's own order). */
export function cachedPages(dir = CACHE): { title: string; text: string }[] {
  const list = JSON.parse(readFileSync(join(dir, 'pages.json'), 'utf8')) as { pageid: number; title: string }[]
  return list.flatMap((p) => {
    const f = join(dir, `page-${String(p.pageid)}.wikitext`)
    return existsSync(f) ? [{ title: p.title, text: readFileSync(f, 'utf8') }] : []
  })
}

/** The file as committed: one point a line, so a delta's diff reads row by row. */
export function succorJson(b: SuccorBuild): string {
  return `[\n${b.points.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`
}

/** The drawn extent of a zone's map files (every `<stem>.txt` and `<stem>_N.txt`); null with none. */
function extentOf(maps: string, stem: string): { x0: number; x1: number; y0: number; y1: number } | null {
  const files = readdirSync(maps).filter((f) => new RegExp(`^${stem}(_\\d+)?\\.txt$`, 'i').test(f))
  let e: { x0: number; x1: number; y0: number; y1: number } | null = null
  const add = (x: number, y: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    e = e === null ? { x0: x, x1: x, y0: y, y1: y } : { x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }
  }
  for (const f of files) {
    for (const line of readFileSync(join(maps, f), 'latin1').split(/\r?\n/)) {
      const n = line.slice(1).split(',').map((t) => Number(t.trim()))
      if (line.startsWith('L')) {
        add(n[0], n[1])
        add(n[3], n[4])
      } else if (line.startsWith('P')) add(n[0], n[1])
    }
  }
  return e
}

function main(): void {
  const at = process.argv.indexOf('--maps')
  const maps = at < 0 ? null : process.argv[at + 1]
  const b = buildSuccor(cachedPages())
  writeFileSync(OUT, succorJson(b))
  console.log(`${String(b.points.length)} succor points written to src/shared/succorPoints.json`)
  for (const s of b.skipped) console.log(`  left out: ${s.page}: "${s.entry}" (${s.why})`)
  if (maps === null) return
  for (const p of b.points) {
    const e = extentOf(maps, p.zone)
    const s = succorSpot(p)
    if (e === null) console.log(`  no map: ${p.zone}`)
    else if (s.x < e.x0 || s.x > e.x1 || s.y < e.y0 || s.y > e.y1) console.log(`  OUTSIDE the map: ${p.zone} ${p.loc.join(', ')} (${p.note})`)
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) main()
