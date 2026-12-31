// The page and overlay fixes of 2026-12-26, the hooks run for real through `tests/hookHost.mts`: Find on page's two
// timers, a mob card's short hold, the maps' folder change, and the pinned overlays' pointer.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { MobKnowledge } from '../src/shared/types'
import { mountHook } from './hookHost.mjs'

const source = (path: string): string => readFileSync(new URL(`../src/renderer/src/${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n')

const store = new Map<string, string>()
const g = globalThis as { window?: unknown; document?: unknown; localStorage?: unknown }
g.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k)
}
g.document = { querySelectorAll: () => [] }

let folderChanged: () => void = () => undefined
let hotkey: () => void = () => undefined
g.window = {
  eq: {
    onEqConfigChanged: (cb: () => void) => {
      folderChanged = cb
      return () => undefined
    }
  },
  eqOverlay: {
    onZoneLootInteract: (cb: () => void) => {
      hotkey = cb
      return () => undefined
    }
  }
}

const settled = (): Promise<void> => new Promise((r) => setImmediate(r))

test('Find on page: a page change never cancels the typed search, and a busy page still rescans', async (t) => {
  const { findTimers } = await import('../src/renderer/src/lib/findInPage')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const runs: boolean[] = []
  const timers = findTimers((keep) => runs.push(keep))
  t.mock.timers.tick(100)
  timers.pageChanged()
  t.mock.timers.tick(20)
  assert.deepEqual(runs, [false], 'the typed search ran at 120 ms')
  for (let i = 0; i < 3; i++) {
    t.mock.timers.tick(100)
    timers.pageChanged()
  }
  assert.deepEqual(runs, [false, true], 'changes 100 ms apart do not push the rescan off')
  timers.stop()
  t.mock.timers.tick(1000)
  assert.equal(runs.length, 2)
})

test('a mob card asks again once its record is a few seconds old', async (t) => {
  const { useMobKnowledge } = await import('../src/renderer/src/lib/hoverCards')
  t.mock.timers.enable({ apis: ['Date'] })
  let asks = 0
  const lookup = (name: string): Promise<MobKnowledge> => Promise.resolve({ name, asked: ++asks } as unknown as MobKnowledge)
  const open = async (): Promise<unknown> => {
    const host = mountHook(() => useMobKnowledge('a zol ghoul knight', lookup))
    await settled()
    const data = host.render().data
    host.unmount()
    return (data as unknown as { asked: number }).asked
  }
  assert.equal(await open(), 1)
  t.mock.timers.tick(4_000)
  assert.equal(await open(), 1, 'a second hover right after costs nothing')
  t.mock.timers.tick(2_000)
  assert.equal(await open(), 2, 'the loot counts have moved by now')
})

// The alert store's module takes `@shared` paths the unit runner does not resolve, so the hook is pinned by its text.
test('the export card counts the alerts there are now', () => {
  assert.match(source('features/profiles/ProfileSharing.tsx'), /useAlertCount\(usePrefsSeed\(\)\.alertCount\)/)
  const hook = source('features/profiles/useAlertCount.ts')
  assert.match(hook, /onAlertStoreChange\(\(\) => setCount\(currentDefs\(\)\.length\)\)/)
  assert.match(hook, /refreshAlertStore\(\)/)
})

test('a new EverQuest folder moves the maps revision, with only the zone graph asked for', async () => {
  const { useMapsRevision } = await import('../src/renderer/src/features/maps/useMapData')
  const host = mountHook(() => useMapsRevision())
  const before = host.value
  folderChanged()
  assert.equal(host.render(), before + 1)
  host.unmount()
})

test('interact mode waits for a pointer that has not come in yet', async (t) => {
  const { useZoneInteract, INTERACT_LEAVE_MS } = await import('../src/renderer/src/overlay/useZoneInteract')
  const { overlayPointerExited } = await import('../src/renderer/src/overlay/pointerExit')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const captured: boolean[] = []
  const host = mountHook(() => useZoneInteract({ locked: true, capture: (_reason, on) => void captured.push(on) }))
  host.act(() => hotkey())
  captured.length = 0
  host.act(() => overlayPointerExited())
  t.mock.timers.tick(1)
  assert.deepEqual(captured, [true], 'the window takes the mouse again')
  t.mock.timers.tick(INTERACT_LEAVE_MS * 2)
  assert.equal(host.render().interact, true)
  host.act(() => host.value.onEnter())
  host.act(() => overlayPointerExited())
  t.mock.timers.tick(INTERACT_LEAVE_MS)
  assert.equal(host.render().interact, false, 'one that came in and left still ends it')
  host.unmount()
})

test('Zone & loot interact mode also ends when nothing is heard of the mouse, and does not take it back (issue #62)', async (t) => {
  const { useZoneInteract } = await import('../src/renderer/src/overlay/useZoneInteract')
  const { overlayQuiet } = await import('../src/renderer/src/overlay/pointerExit')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const captured: string[] = []
  const host = mountHook(() => useZoneInteract({ locked: true, capture: (reason, on) => void captured.push(`${reason} ${String(on)}`) }))
  host.act(() => hotkey())
  host.act(() => overlayQuiet())
  t.mock.timers.tick(10_000)
  assert.equal(host.render().interact, false)
  assert.deepEqual(captured, ['interact true', 'interact false'])
  host.unmount()
})

test('an open header list closes when the pointer leaves the overlay', async (t) => {
  const { useCloseOnPointerExit } = await import('../src/renderer/src/overlay/OverlayHeader')
  const { overlayPointerExited } = await import('../src/renderer/src/overlay/pointerExit')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let open = false
  let closed = 0
  const host = mountHook(() => useCloseOnPointerExit(open, () => void closed++))
  overlayPointerExited()
  assert.equal(closed, 0, 'nothing is open')
  open = true
  host.render()
  overlayPointerExited()
  assert.equal(closed, 1)
  host.unmount()
  assert.match(source('overlay/OverlayHeader.tsx'), /useCloseOnPointerExit\(open && locked, \(\) => setOpenCaptured\(false\)\)/)
})

test('pins follow the map drawn, the find box keeps its focus, and the drag frame wraps', () => {
  const maps = source('features/maps/MapsView.tsx')
  assert.match(maps, /zoneLongName\(data\?\.zone \?\? zone, raw\)/)
  assert.match(maps, /useZonePane\(\{ vp, data, zoneName: drawnName,/)
  assert.match(source('components/FindBar.tsx'), /onFocus=\{\(e\) => e\.nativeEvent\.stopPropagation\(\)\}/)
  assert.match(source('overlay/DragFrame.tsx'), /flexWrap: 'wrap'/)
})
