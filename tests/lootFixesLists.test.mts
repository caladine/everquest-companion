// The loot and inventory fixes of 2026-12-26: imported favorites are taken up at once, a loose exaltation or
// ornament has a mark of its own and no price, the Currencies link opens on an unfiltered list, a held port item
// is named first, and three clicks that did the wrong thing.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { CarryRow } from '../src/shared/carryAll'
import { heldFirst } from '../src/shared/travelRoute'

const stored = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, v),
  removeItem: (k: string) => void stored.delete(k)
}

const { createQuestFlagStore } = await import('../src/renderer/src/features/favorites/useQuestFlags')
const { heldItems, judge, markName, priced } = await import('../src/renderer/src/features/inventory/heldItems')
const { pressHeldMark, readHeldMarks } = await import('../src/renderer/src/features/inventory/keepMarks')
const { pressCurrenciesPlace } = await import('../src/renderer/src/lib/currenciesLink')
const { lastFilter, rememberFilter } = await import('../src/renderer/src/lib/viewHistory')

const source = (path: string): string => readFileSync(new URL(`../src/renderer/src/${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n')

test('an imported favorite is read at once, and the next star keeps it', () => {
  stored.set('eq.favorites', '["mine"]')
  const store = createQuestFlagStore('eq.favorites')
  let told = 0
  store.subscribe(() => told++)
  stored.set('eq.favorites', '["mine","sky key"]')
  store.reload()
  assert.deepEqual([...store.snapshot()], ['mine', 'sky key'])
  assert.equal(told, 1)
  store.toggle('new star')
  assert.equal(stored.get('eq.favorites'), '["mine","sky key","new star"]')
  assert.match(source('features/profiles/ShareImportDialog.tsx'), /writeUiPrefs\(res\.ui\)\n\s*reloadFavorites\(\)/)
})

test('a loose exaltation or ornament has its own mark and no price; the item keeps its own', () => {
  const rows = ['', ' (Exaltation)', ' (Ornamentation)'].map(
    (suffix, i) => ({ name: `Polished Mithril Mask${suffix}`, lane: 'bank', location: `Bank${String(i + 1)}`, count: 1 }) as CarryRow
  )
  const [mask, gem, ornament] = heldItems(rows)
  let keys = pressHeldMark([], markName(mask!), 'keep')
  keys = pressHeldMark(keys, markName(gem!), 'junk')
  const marks = readHeldMarks(keys)
  const judged = [mask!, gem!, ornament!].map((it) => judge(it, undefined, new Map(), marks))
  assert.deepEqual(judged.map((j) => j.mark), ['keep', 'junk', undefined])

  const log = { sales: new Map(), vendor: new Map() }
  const watch = { entries: [] }
  assert.ok(priced(judged[0]!, log, watch).prices !== undefined)
  assert.equal(priced(judged[1]!, log, watch).prices, undefined)
  assert.equal(priced(judged[2]!, log, watch).prices, undefined)
  assert.match(source('features/inventory/InventoryView.tsx'), /keep\.press\(markName\(it\), m\.mark\)/)
})

test('the Currencies link leaves no search or use button over the list', () => {
  rememberFilter('inventory', 'query', 'fungi')
  rememberFilter('inventory', 'use', 'junk')
  pressCurrenciesPlace()
  assert.equal(lastFilter('inventory', 'query'), '')
  assert.equal(lastFilter('inventory', 'use'), null)
})

test('a port item you hold is named before the ones you do not', () => {
  assert.deepEqual(heldFirst(['10 Dose', '5 Dose', 'single'], ['single']), ['single', '10 Dose', '5 Dose'])
  assert.match(source('features/maps/TravelRoutes.tsx'), /const ordered = heldFirst\(ports, held\)/)
})

test('a history row’s item name does not also run the row', () => {
  assert.match(source('features/tradeskills/HistoryPanel.tsx'), /onClick=\{\(e\) => \{ e\.stopPropagation\(\) \}\}>\n\s*<ItemLabel name=\{row\.item\} \/>/)
})

test('Forget on a loadout asks first', () => {
  const gear = source('features/inventory/LoadoutGear.tsx')
  assert.match(gear, /onClick=\{\(\) => setAsking\(true\)\} data-testid="inventory-loadouts-forget"/)
  assert.match(gear, /<Confirm [^\n]*color="error"[^\n]*onConfirm=\{\(\) => gear\.forget\(\{ loadout: l\.id \}\)\}>/)
})

test('Closest port reads its crossings off the corrected graph, and counts the ones the folded row cuts', () => {
  assert.match(source('features/maps/useZoneTravel.ts'), /travelSeams\(graph === null \|\| stem === null \? exits : \(graph\.get\(stem\) \?\? \[\]\), eraOnly\)/)
  const card = source('features/maps/MapTravelCard.tsx')
  assert.match(card, /Math\.max\(0, crossingEnd\(travel, zone\) - LINES\)/)
  assert.match(card, /more=\{more\}/)
})
