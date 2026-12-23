// gen-wiki-titles.mts — writes src/main/data/wikiTitles.json, the page titles the wiki had when our data
// was built, so Copy on the Gaps tab can say whether a page exists without asking the wiki (owner,
// 2026-12-23, requirements/wiki-traffic.md; the rules are sources/wikiTitles.ts).
//
//   npx tsx scripts/gen-wiki-titles.mts                 from this checkout's cached pack
//   npx tsx scripts/gen-wiki-titles.mts --pack <file>   from another checkout's (the pack is gitignored)
//   npx tsx scripts/gen-wiki-titles.mts --dry-run       the counts, nothing written
//
// Offline: the pack eoz-compare.mts cached (scripts/sources/cache/eoz) and committed files, never GitHub,
// never the wiki. The same inputs give the same bytes. Run it after the pack import and the delta, then
// `npm run gen:data-weight` (the file is over the data-weight ledger's floor).

import { existsSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { gunzipSync, gzipSync } from 'zlib'
import { gatherTitles, titlesJson, type PackTitle } from './sources/wikiTitles'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src/main/data/wikiTitles.json')
const SOURCE = "eqlwiki.com page titles: the wiki's GitHub data pack (Maergoth/EQL-EOZ, branch dataset, `wikiEntities`) and the titles our own data states (scripts/gen-wiki-titles.mts)"

interface Pack {
  meta: { version: string; generatedAt: string }
  zones: { wikiTitle?: string }[]
  wikiEntities: { titles: PackTitle[]; npcs: PackTitle[]; items: PackTitle[] }
}
/** A page record: its title, and the redirects that land on it. */
interface Page {
  page: string
  otherNames?: string[]
}

function packPath(argv: readonly string[]): string {
  const i = argv.indexOf('--pack')
  const given = i < 0 ? undefined : argv[i + 1]
  if (i >= 0 && given === undefined) throw new Error('--pack needs a file')
  return given === undefined ? join(ROOT, 'scripts/sources/cache/eoz/eqlwiki-eye-of-zomm-data.json.gz') : resolve(given)
}

const committed = (file: string): unknown => JSON.parse(readFileSync(join(ROOT, file), 'utf8'))
const pageTitles = (pages: readonly Page[]): string[] => pages.flatMap((p) => [p.page, ...(p.otherNames ?? [])])

/** The titles the committed data states: item, mob and quest pages, spells, the other pages, the redirects. */
function ownTitles(): string[][] {
  const data = 'src/renderer/src/data/eqlegends'
  return [
    pageTitles(Object.values((committed('src/main/data/items.json') as { items: Record<string, Page> }).items)),
    pageTitles((committed(`${data}/mobs.json`) as { mobs: Page[] }).mobs),
    (committed(`${data}/quests.json`) as { quests: Page[] }).quests.map((q) => q.page),
    (committed('src/main/data/spells.json') as { spells: { name: string }[] }).spells.map((s) => s.name),
    (committed('src/main/data/wikiPages.json') as { pages: { title: string }[] }).pages.map((p) => p.title),
    (committed('scripts/sources/cache/redirects/redirects.json') as { redirects: { from: string }[] }).redirects.map((r) => r.from)
  ]
}

function main(argv: readonly string[]): void {
  const from = packPath(argv)
  if (!existsSync(from)) {
    console.error(`gen-wiki-titles: no data pack at ${from} (scripts/eoz-compare.mts caches it; --pack names another checkout's)`)
    process.exit(1)
  }
  const pack = JSON.parse(gunzipSync(readFileSync(from)).toString('utf8')) as Pack
  const { titles, npcs, items } = pack.wikiEntities
  const all = gatherTitles([titles, npcs, items, pack.zones.map((z) => z.wikiTitle ?? ''), ...ownTitles()])
  const text = titlesJson({ source: SOURCE, packVersion: pack.meta.version, packBuiltAt: pack.meta.generatedAt }, all)
  const same = existsSync(OUT) && readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') === text
  if (!same && !argv.includes('--dry-run')) writeFileSync(OUT, text)
  console.log(`wiki titles: ${String(all.length)} (the pack lists ${String(titles.length)}, built ${pack.meta.generatedAt}); ${String(Buffer.byteLength(text))} bytes, ${String(gzipSync(text).length)} gzipped; ${same ? 'unchanged' : argv.includes('--dry-run') ? 'not written (dry run)' : 'written'}`)
}

main(process.argv.slice(2))
