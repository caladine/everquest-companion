// tests/cleanupSweep.mts — the Inventory tab's Cleanup judged over EVERY item the app knows, for several made-up characters:
// `node --import tsx tests/cleanupSweep.mts [sample size]`. Prints how many of each reason, a random sample
// of the Safe answers with their proof to read by hand, and exits 1 when an uncollected collection piece comes out Safe
// (read from the local game install, which is never committed; skipped without one). Run it after any change to
// src/shared/cleanup or the item data.

import { readFileSync } from 'node:fs'
import type { ClassAbbr } from '../src/shared/classCombo'
import { COLLECTION_ACHIEVEMENTS_FILE, COLLECTION_FILE_NAMES, parseCollectionCatalogue } from '../src/shared/collections/catalogue'
import { proofOf } from '../src/shared/cleanup/proof'
import { cleanup, type Cleanup, type CleanRow } from '../src/shared/cleanup/rows'
import type { CleanupPiece } from '../src/shared/cleanup/types'
import { buildBisSheet, usableBy } from '../src/shared/planner/bisSheet'
import { itemHasteRoom } from '../src/shared/planner/statCaps'
import { defaultBoard } from '../src/shared/planner/tierDefaults'
import { TRADESKILLS } from '../src/shared/tradeskills'
import { gearRows, itemNames, modelOf, worldOf, type Hold, type Player } from './cleanupWorld.mts'

const SAMPLE = Number(process.argv[2] ?? 40)
const INSTALL = process.env.EQL_RESOURCES ?? 'C:/Users/Public/Daybreak Game Company/Installed Games/EverQuest Legends/Resources'

let seed = 11
const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648

function pieces(): Record<string, CleanupPiece> {
  const read = (f: string): string => readFileSync(`${INSTALL}/${f}`, 'utf8')
  try {
    const files = Object.fromEntries(Object.entries(COLLECTION_FILE_NAMES).map(([k, f]) => [k, read(f)])) as Record<keyof typeof COLLECTION_FILE_NAMES, string>
    const c = parseCollectionCatalogue({ ...files, achievements: read(COLLECTION_ACHIEVEMENTS_FILE) })
    return Object.fromEntries(c.items.map((i) => [i.name, { page: c.pages.find((p) => p.id === i.pageId)?.title ?? '', book: '', inBook: 'no' as const }]))
  } catch {
    return {}
  }
}

/** A character with worn gear at +5, a few hundred random things in store, and known tradeskills. */
function rich(classes: readonly ClassAbbr[]): Hold[] {
  const mine = gearRows.filter((r) => usableBy(r, classes) && r.unobtainable !== true && rnd() < 0.3)
  const sheet = buildBisSheet({ rows: mine, setup: { board: defaultBoard('classes', classes), step: 4, split: false, caps: {} }, model: modelOf(classes), classes, hasteRoom: itemHasteRoom(60, 0) })
  const worn = sheet.cells.flatMap((c) => (c.pick === undefined ? [] : [{ name: `${c.pick.row.name} +5`, lane: 'worn' }]))
  const store = itemNames.filter(() => rnd() < 0.04).map((name) => ({ name, lane: ['bags', 'bank', 'hoard'][Math.floor(rnd() * 3)] }))
  return [...worn, ...store]
}

const known = pieces()
const levels = Object.fromEntries(TRADESKILLS.map((t, i) => [t, [0, 100, 200, 300][i % 4]]))
const players: { say: string; holds: Hold[]; p: Player }[] = [
  { say: 'WAR MNK CLR, holds nothing', holds: [], p: { classes: ['WAR', 'MNK', 'CLR'] } },
  { say: 'classes not known, holds nothing', holds: [], p: { classes: [] } },
  ...([['WAR', 'MNK', 'CLR'], ['ENC', 'WIZ', 'NEC'], ['RNG', 'DRU', 'BST'], ['SHD']] as ClassAbbr[][]).map((classes, i) => ({ say: `${classes.join(' ')}, geared`, holds: rich(classes), p: { classes, skills: i % 2 === 0 ? levels : Object.fromEntries(TRADESKILLS.map((t) => [t, 300])) } }))
]

const text = (r: CleanRow): string => proofOf(r, { place: (l) => l, rules: false }).map((l) => `      ${l.mark.padEnd(5)} ${l.q}: ${l.a.join(' / ')}`).join('\n')

function answers(c: Cleanup): CleanRow[] {
  const held = new Set(c.rows.map((r) => r.base))
  return [...c.rows, ...itemNames.filter((n) => !held.has(n)).map((n) => c.ask(n))]
}

let bad = 0
const safes: { who: string; row: CleanRow }[] = []
for (const { say, holds, p } of players) {
  const at = performance.now()
  const world = worldOf(holds, { ...p, pieces: known })
  const rows = answers(cleanup(world))
  const counts = new Map<string, number>()
  for (const r of rows) counts.set(`${r.group} ${r.verdict.code}`, (counts.get(`${r.group} ${r.verdict.code}`) ?? 0) + 1)
  console.log(`\n${say}: ${String(rows.length)} items, ${(performance.now() - at).toFixed(0)} ms`)
  console.log([...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${k} ${String(n)}`).join('\n'))
  for (const r of rows) {
    if (r.group !== 'safe') continue
    if (known[r.base] !== undefined) {
      bad++
      console.log(`WRONG: ${r.name} is a collection piece not collected, and came out Safe`)
    } else safes.push({ who: say, row: r })
  }
}
console.log(`\n${String(Object.keys(known).length)} collection pieces checked, ${String(bad)} Safe. ${String(safes.length)} Safe answers in all; ${String(SAMPLE)} of them:`)
for (let i = 0; i < SAMPLE && safes.length > 0; i++) {
  const [s] = safes.splice(Math.floor(rnd() * safes.length), 1)
  console.log(`\n${s.row.name} | ${s.row.act} | ${s.row.why} | ${s.who}\n${text(s.row)}`)
}
process.exitCode = bad > 0 ? 1 : 0
