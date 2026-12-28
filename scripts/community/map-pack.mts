// Write the in-game map pack without the app: the same marks (features/maps/packMarkers.ts) and the same writer
// (main/maps/communityPack.ts) as the Cartographer view's "Generate maps". For trying a change to either against real maps.
//
//   node --import tsx scripts/community/map-pack.mts --eq-root <game folder> [--out <folder>] [--kinds <a,b>] [--no-symbols] [--dark]
//
// It writes <game folder>/maps/Community-Edition (with --dark, Community-Edition-Dark, for the game's dark map window) and nothing else. With --out, the default maps are copied there first and
// the pack is written beside the copy, so the game folder is only read.
// --kinds a,b,c writes only those kinds (shared/mapMarkers.ts MARKER_KINDS), in every zone; without it, what the app starts with.
// UNLIKE THE APP it has no player: the voidlings are the wiki's and the shipped seed's, not those of a log, and the Era
// choice is the default (what is out now).

import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { generatePack, safePackRequest } from '../../src/main/maps/communityPack'
import { portsInClient, portsInEra, zonePorts } from '../../src/main/zonePorts'
import { resolveSpellFiles } from '../../src/main/resist/spellFiles'
import { parseSpellsUs } from '../../src/main/resist/spellsUsParse'
import { DEFAULT_KINDS, MARKER_KINDS, type PackCounts, type PackRefusal, type PackResult, type PackZone } from '../../src/shared/mapMarkers'
import { NO_LEVELS, START_LEVELS, type PackWanted } from '../../src/shared/packLevels'
import { voidlingSpots, type VoidlingSpot } from '../../src/shared/voidlings'
import type { ZonePort } from '../../src/shared/zoneTravel'
import { ZONE_FILE_EXTS } from '../../src/shared/clientZones'

const { values } = parseArgs({ options: { 'eq-root': { type: 'string' }, out: { type: 'string' }, kinds: { type: 'string' }, 'no-symbols': { type: 'boolean', default: false }, dark: { type: 'boolean', default: false } } })
const source = values['eq-root'] ?? ''
if (source === '') throw new Error('--eq-root <game folder> is needed')

// The renderer's modules are loaded by path: the node project does not list them, so a static import fails its typecheck.
interface Marks {
  zones: PackZone[]
  counts: PackCounts
  noSpot: { voidlings: number; ports: number; mobs: number; unsure: number }
  crowded: { name: string; layer: number; marks: number }[]
}
type Written = Extract<PackResult, { ok: true }>
const maps = (file: string): Promise<unknown> => import(new URL(`../../src/renderer/src/features/maps/${file}.ts`, import.meta.url).href) as Promise<unknown>
const { packKey, packMarkers, packSources } = (await maps('packMarkers')) as {
  packKey: (zones: readonly PackZone[]) => string
  packMarkers: (sources: unknown, want: PackWanted) => Marks
  packSources: (i: { catalog: unknown; voidlings: readonly VoidlingSpot[]; ports: readonly ZonePort[]; quests: unknown; era: boolean }) => unknown
}
const { packLeftOut, packRefused, packSummary, packTrouble } = (await maps('packWords')) as {
  packLeftOut: (m: Marks, r: Written) => string[]
  packRefused: (reason: PackRefusal) => string
  packSummary: (r: Written) => string
  packTrouble: (r: Written) => string
}

/** A stand-in game folder under `out`: the default maps, and an empty file for each zone file (their names say which zones exist). */
function standIn(out: string): string {
  mkdirSync(join(out, 'maps'), { recursive: true })
  for (const f of readdirSync(join(source, 'maps'))) if (/\.txt$/i.test(f)) copyFileSync(join(source, 'maps', f), join(out, 'maps', f))
  for (const f of readdirSync(source)) if (ZONE_FILE_EXTS.some((e) => f.toLowerCase().endsWith(e))) writeFileSync(join(out, f), '')
  return out
}

const data = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../src/renderer/src/data/eqlegends/${file}`, import.meta.url), 'utf8'))
const { mobs } = data('mobs.json') as { mobs: unknown }
const { quests } = data('quests.json') as { quests: unknown }
const spells = parseSpellsUs(readFileSync(resolveSpellFiles(source).table, 'latin1'))
const asked = values.kinds?.split(',').map((k) => k.trim())
const kinds = MARKER_KINDS.filter((k) => (asked ?? DEFAULT_KINDS).includes(k))
const levels = asked === undefined ? START_LEVELS : NO_LEVELS
const sources = packSources({
  catalog: mobs,
  voidlings: voidlingSpots(undefined),
  ports: portsInEra(portsInClient(zonePorts(), spells)),
  quests,
  era: true
})
const markers = packMarkers(sources, { kinds, levels })
const request = safePackRequest({ zones: markers.zones, kinds, levels, symbols: !values['no-symbols'], look: values.dark ? 'dark' : 'light', key: packKey(markers.zones) })
if (request === null) throw new Error('the marks do not pass the app\'s own check')
const started = Date.now()
const result = await generatePack(request.zones, { eqRoot: values.out === undefined ? source : standIn(values.out) }, request)
if (result.ok) console.log([packSummary(result), ...packLeftOut(markers, result), packTrouble(result), result.dir].filter((t) => t !== '').join('\n'))
else console.log(packRefused(result.reason), result.dir ?? '')
console.log(JSON.stringify({ ...result, ms: Date.now() - started, known: markers.counts, noSpot: markers.noSpot, crowded: markers.crowded }))
process.exitCode = result.ok && result.failed.length === 0 ? 0 : 1
