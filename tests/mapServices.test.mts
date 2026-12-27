// Bankers and parcel vendors on the Zone map and in the Cartographer (mapServices.ts, shared/parcelVendors.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mobsInZone } from '../src/renderer/src/features/mobs/mobZone'
import type { MobEntry } from '../src/shared/mobTypes'
import { PARCEL_LIKELY, PARCEL_SERVICE, PARCEL_VENDORS, parcelVendor, parcelWords } from '../src/shared/parcelVendors'
import { BANKERS, CONSTRUCT_SERVICE, isBanker } from '../src/shared/townServices'
import { DEFAULT_KINDS } from '../src/shared/mapMarkers'
import { SERVICE_STORES, serviceNote, servicePins, serviceRows, withServices, type MapService } from '../src/renderer/src/features/maps/mapServices'
import { paneMobRows, pinsForRows } from '../src/renderer/src/features/maps/mobPins'
import { packMarkers, packSources } from '../src/renderer/src/features/maps/packMarkers'
import { mob } from './communityPackFixture.mts'

const CATALOG = (JSON.parse(readFileSync(new URL('../src/renderer/src/data/eqlegends/mobs.json', import.meta.url), 'utf8')) as { mobs: MobEntry[] }).mobs
const all = (): boolean => true
const names = (zone: string, s: MapService): string[] => serviceRows(zone, CATALOG, true)[s].map((r) => r.name).sort()

test('every name on the parcel list is one NPC of its zone in the catalog', () => {
  for (const v of PARCEL_VENDORS) {
    const here = mobsInZone(v.zone, CATALOG).filter((m) => m.name === v.name)
    assert.equal(here.length, 1, v.name)
    assert.equal(parcelVendor(here[0]), v.from === 'log' ? 'sure' : 'likely', v.name)
  }
  assert.equal(new Set(PARCEL_VENDORS.map((v) => v.name)).size, PARCEL_VENDORS.length)
})

test("the wiki's own class is enough, the same name elsewhere is not, and only the unproven say so", () => {
  assert.equal(parcelWords(mob('New One', { class: 'Parcels Merchant' })), PARCEL_SERVICE)
  assert.equal(parcelVendor(mob('Jeim', { zones: ['Befallen'] })), null)
  assert.equal(parcelWords(mob('Jeim', { zones: ['Rathe Mountains'] })), `${PARCEL_SERVICE}. ${PARCEL_LIKELY}`)
  assert.equal(parcelWords(mob('Trooper Zishrin', { zones: ['East Cabilis'] })), PARCEL_SERVICE)
  const card = (name: string, zone: string): unknown => serviceNote(paneMobRows(zone, CATALOG, { commons: true }).find((r) => r.name === name) ?? assert.fail(name))
  assert.deepEqual(card('Dun', 'South Qeynos'), { label: 'Service:', text: PARCEL_SERVICE, lines: [PARCEL_LIKELY] })
  assert.deepEqual(card('Trooper Zishrin', 'East Cabilis'), { label: 'Service:', text: PARCEL_SERVICE, lines: [] })
})

test('a zone has its bankers and parcel vendors, those with a spot', () => {
  assert.deepEqual(names('South Qeynos', 'parcel'), ['Dun', 'Ren Pinemyer'])
  assert.deepEqual(names('South Qeynos', 'banker').length, 2)
  assert.deepEqual(names('East Cabilis', 'parcel'), ['Trooper Zishrin'])
  assert.deepEqual(names('South Kaladim', 'parcel'), [], 'Guard Kanuf has no known spot')
  assert.deepEqual(names('New Sebilis Expedition', 'banker'), ['Quartermaster Zevrex'])
  assert.deepEqual(serviceRows(null, CATALOG, true), { banker: [], parcel: [], construct: [] })
})

test('the bankers of the list are bankers in the catalog, but for three it has no page of', () => {
  const missing = BANKERS.filter((b) => {
    const here = mobsInZone(b.zone, CATALOG).filter((m) => m.name === b.name)
    assert.ok(here.every((m) => isBanker(m)), b.name)
    return here.length === 0
  })
  assert.deepEqual(missing.map((b) => b.name), ['Chest', 'Dar Banker Zlopps', 'Doug Jr'])
  assert.equal(isBanker(mob('Sorn Copperhold', { zones: ['Befallen'] })), false, 'the same name elsewhere is not')
})

test("one the player's own log named is a banker on both maps", () => {
  const learned = new Set(["neuven f'lok", 'dun'])
  assert.equal(isBanker(mob('Dun')), false)
  assert.ok(serviceRows('South Qeynos', CATALOG, true, learned).banker.some((r) => r.name === 'Dun'))
  const src = packSources({ catalog: [mob('Dun')], voidlings: [], ports: [], quests: [], era: true, bankers: learned })
  assert.deepEqual(packMarkers(src, ['banker']).zones.flatMap((z) => z.markers.map((m) => m.label)), ['Dun (Banker)'])
})

test('the Constructed Potential stands where a /loc was taken beside it, on both maps, and nowhere else', () => {
  const [row, ...more] = serviceRows('New Sebilis Expedition', CATALOG, true).construct
  assert.deepEqual([row.name, row.pins, more.length], ['Constructed Potential', [{ x: -104, y: -319, z: -20 }], 0])
  assert.deepEqual(serviceNote(row), { label: 'Service:', text: CONSTRUCT_SERVICE, lines: [] })
  assert.deepEqual(names('Grobb', 'construct'), [])
  const src = packSources({ catalog: CATALOG, voidlings: [], ports: [], quests: [], era: true })
  assert.deepEqual(packMarkers(src, ['construct']).zones.map((z) => [z.zone, z.markers]), [['newsebexp', [{ kind: 'construct', x: -104, y: -319, z: -20, label: 'Constructed Potential (motes)' }]]])
})

test('switched on, each is drawn once: its own mark in place of its pin, and also when the list leaves it out', () => {
  const rows = serviceRows('South Qeynos', CATALOG, true)
  const listed = pinsForRows(paneMobRows('South Qeynos', CATALOG, { commons: true })).pins
  const on = servicePins(rows, all)
  const drawn = withServices(listed, on)
  assert.equal(drawn.length, listed.length, 'none added, none lost')
  assert.equal(new Set(drawn.map((p) => p.key)).size, drawn.length)
  assert.deepEqual([...on.kinds.values()].sort(), ['banker', 'banker', 'parcel', 'parcel'])
  assert.deepEqual(withServices([], on), on.pins, 'a search for another mob keeps them')
  assert.equal(withServices(listed, servicePins(rows, () => false)), listed, 'both off: the pins as they were')
  assert.deepEqual([...servicePins(rows, (s) => s === 'banker').kinds.values()], ['banker', 'banker'])
})

test('bankers and parcels start off, the Constructed Potential on, and they are remembered', () => {
  const kept = new Map<string, string>()
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } })
  try {
    assert.deepEqual([SERVICE_STORES.banker.load(), SERVICE_STORES.parcel.load(), SERVICE_STORES.construct.load()], [false, false, true])
    SERVICE_STORES.banker.save(true)
    assert.deepEqual([...kept], [['eq.maps.showBankers', '1']])
    SERVICE_STORES.banker.save(false)
    assert.equal(kept.size, 0)
  } finally {
    if (before === undefined) Reflect.deleteProperty(globalThis, 'localStorage')
    else Object.defineProperty(globalThis, 'localStorage', before)
  }
})

test('the in-game maps have them only when asked, once each, and say which are not confirmed', () => {
  const src = packSources({ catalog: CATALOG, voidlings: [], ports: [], quests: [], era: true })
  const here = (kinds: Parameters<typeof packMarkers>[1], zone: string): [string, string][] => (packMarkers(src, kinds).zones.find((z) => z.zone === zone)?.markers ?? []).map((m) => [m.kind, m.label])
  assert.deepEqual(here(['parcel'], 'qeynos').sort(), [['parcel', 'Dun (likely Parcels)'], ['parcel', 'Ren Pinemyer (likely Parcels)']])
  assert.deepEqual(here(['parcel'], 'cabeast'), [['parcel', 'Trooper Zishrin (Parcels)']])
  assert.ok(here(DEFAULT_KINDS, 'qeynos').every(([kind]) => kind !== 'parcel'))
  const both = here([...DEFAULT_KINDS, 'parcel'], 'qeynos').filter(([, label]) => label.startsWith('Ren Pinemyer'))
  assert.deepEqual(both, [['parcel', 'Ren Pinemyer (likely Parcels)']], 'not a second time as a merchant')
})
