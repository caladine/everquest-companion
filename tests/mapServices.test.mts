// Bankers and parcel vendors on the Zone map and in the Cartographer (mapServices.ts, shared/parcelVendors.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mobsInZone } from '../src/renderer/src/features/mobs/mobZone'
import type { MobEntry } from '../src/shared/mobTypes'
import { PARCEL_LIKELY, PARCEL_SERVICE, PARCEL_VENDORS, parcelVendor, parcelWords } from '../src/shared/parcelVendors'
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
  assert.deepEqual(serviceRows(null, CATALOG, true), { banker: [], parcel: [] })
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

test('both switches start off and are remembered', () => {
  const kept = new Map<string, string>()
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } })
  try {
    assert.deepEqual([SERVICE_STORES.banker.load(), SERVICE_STORES.parcel.load()], [false, false])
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
