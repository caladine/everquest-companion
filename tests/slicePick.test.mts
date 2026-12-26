// The app-wide slice pick: a picked session stops at a later mark from another window (the overlays' New
// session), and editing one end of a custom slice leaves the other end as it was picked, open included.
import test from 'node:test'
import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
import type { ReactElement, ReactNode } from 'react'
import { mountHook } from './hookHost.mjs'
import { withReactGlobal } from './reactGlobal.mts'
import { EMPTY_PROGRESSION } from '../src/renderer/src/features/leveling/progressionDelta.ts'
import { SCOPE_SELECTION_OPENING } from '../src/shared/scopeSelection.ts'
import type { SliceRange, Timeslice } from '../src/shared/timeslice.ts'
// Resolve the renderer's Vite alias for these modules.
const aliases = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith('@shared/') ? new URL(`../src/shared/${specifier.slice(8)}`, import.meta.url).href : specifier, context)
} })
const { resetTimeslice, useTimesliceOn } = await import('../src/renderer/src/features/timeslice/useTimeslice')
const { SliceControls } = await import('../src/renderer/src/features/timeslice/SliceBar')
aliases.deregister()

let pushMarks: (m: number[]) => void = () => undefined
;(globalThis as unknown as { window: unknown }).window = {
  eq: {
    getSessionMarks: () => Promise.resolve([1_000]),
    addSessionMark: () => Promise.resolve([1_000]),
    onSessionMarks: (cb: (m: number[]) => void) => {
      pushMarks = cb
      return (): void => undefined
    },
    getScopeSelection: () => Promise.resolve(SCOPE_SELECTION_OPENING),
    setScopeSelection: () => undefined,
    onScopeSelection: () => (): void => undefined
  }
}

test('a mark pressed in another window closes the picked session', async () => {
  resetTimeslice()
  const extra = [500, 5_000]
  const host = mountHook(() => useTimesliceOn(EMPTY_PROGRESSION, extra))
  await new Promise((r) => setTimeout(r, 0))
  host.render()
  host.act(() => host.value.pickSegment(2))
  assert.equal(host.value.custom?.t1, Infinity)
  host.act(() => pushMarks([1_000, 3_000]))
  assert.equal(host.value.segmentIndex, 2)
  assert.deepEqual(host.value.custom, { t0: 1_000, t1: 3_000 })
  assert.equal(host.value.slice.range.t1, 3_000)
  host.unmount()
})

test('at the mark cap the picked session keeps its own instants while the ordinals shift', async () => {
  resetTimeslice()
  const extra = [500, 50_000]
  const marks = Array.from({ length: 24 }, (_, i) => (i + 1) * 1_000)
  const host = mountHook(() => useTimesliceOn(EMPTY_PROGRESSION, extra))
  await new Promise((r) => setTimeout(r, 0))
  host.act(() => pushMarks(marks))

  host.act(() => host.value.pickSegment(3))
  host.act(() => pushMarks([...marks.slice(1), 25_000]))
  assert.deepEqual(host.value.custom, { t0: 2_000, t1: 3_000 })
  assert.equal(host.value.segmentIndex, 2)

  host.act(() => pushMarks(marks))
  host.act(() => host.value.pickSegment(25))
  host.act(() => pushMarks([...marks.slice(1), 25_000]))
  assert.deepEqual(host.value.custom, { t0: 24_000, t1: 25_000 }, 'closed, not moved on to the new session')
  assert.equal(host.value.segmentIndex, 24)

  // Its own start mark dropped: the closed range stays closed and claims no ordinal.
  host.act(() => pushMarks(Array.from({ length: 24 }, (_, i) => 30_000 + i)))
  assert.deepEqual(host.value.custom, { t0: 24_000, t1: 25_000 })
  assert.equal(host.value.segmentIndex, null)
  host.unmount()
})

type El = ReactElement<Record<string, unknown>>

/** The datetime field with this label, found by calling the bar's hook-free function components. */
function findField(node: unknown, label: string): El | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findField(n, label)
      if (hit) return hit
    }
    return null
  }
  if (typeof node !== 'object' || node === null || !('props' in node)) return null
  const el = node as El
  if (el.props.type === 'datetime-local' && el.props.label === label) return el
  if (typeof el.type === 'function' && el.type.name === 'CustomRange') {
    return findField((el.type as (p: unknown) => ReactNode)(el.props), label)
  }
  return findField(el.props.children, label)
}

function edit(label: string, custom: SliceRange | null): SliceRange {
  let wrote: SliceRange | null = null
  const slice = { id: 'custom', range: { t0: 1_000, t1: 9_000 } } as unknown as Timeslice
  const tree = SliceControls({ available: ['custom'], slice, custom, testId: 's', onPick: () => undefined, onCustom: (r) => (wrote = r) })
  const field = findField(tree, label)
  assert.ok(field, label)
  ;(field.props.onChange as (e: unknown) => void)({ target: { value: '2026-12-26T14:00' } })
  assert.ok(wrote)
  return wrote
}

const TYPED = new Date('2026-12-26T14:00').getTime()

test('editing one end of a custom slice does not freeze the other', (t) => {
  withReactGlobal(t)
  assert.deepEqual(edit('From', null), { t0: TYPED, t1: Infinity }, 'the whole record: To stays open')
  assert.deepEqual(edit('From', { t0: 2_000, t1: Infinity }), { t0: TYPED, t1: Infinity })
  assert.deepEqual(edit('To', null), { t0: -Infinity, t1: TYPED })
  assert.deepEqual(edit('From', { t0: 2_000, t1: 3_000 }), { t0: TYPED, t1: 3_000 })
})
