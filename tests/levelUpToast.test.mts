// The level-up toast's baseline, run through `tests/hookHost.mts` and the real module store: a new character's
// first ding toasts, and archived history shown behind the world-changed frame toasts nothing.
import test from 'node:test'
import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
import { mountHook } from './hookHost.mjs'
import { MODULE_WORLD_CHANGED, type ModuleChanged } from '../src/shared/types.ts'
// Resolve the renderer's Vite alias for these modules.
const aliases = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith('@shared/') ? new URL(`../src/shared/${specifier.slice(8)}`, import.meta.url).href : specifier, context)
} })
const { useLevelUpToast } = await import('../src/renderer/src/features/leveling/useLevelUpToast')
aliases.deregister()

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 60))

interface Served {
  seq: number
  state: unknown
}
const served: Record<string, Served> = {}
const serve = (seq: number, dings: [level: number, ts: number][]): void => {
  served.leveling = { seq, state: { levels: dings.map(([level, ts]) => ({ level, ts })) } }
}
const cursorCbs: ((c: ModuleChanged) => void)[] = []
const toasts: string[] = []
const eq = {
  getModuleSnapshot: (id: string) => Promise.resolve(served[id] ?? null),
  onModuleChanged: (cb: (c: ModuleChanged) => void) => {
    cursorCbs.push(cb)
    return (): void => void cursorCbs.splice(cursorCbs.indexOf(cb), 1)
  },
  onCharacter: () => (): void => undefined,
  onEqConfigChanged: () => (): void => undefined,
  getLevelUnlocks: () => Promise.resolve({ spells: [], skills: {} }),
  getRulesOverride: () => Promise.resolve(null),
  showToast: (t: { title: string }) => toasts.push(t.title)
}
;(globalThis as unknown as { window: unknown }).window = { eq }
const emit = (c: ModuleChanged): void => {
  for (const cb of [...cursorCbs]) cb(c)
}

test('the first ding of a log with none toasts; archived dings shown later do not', async () => {
  serve(1, [])
  const host = mountHook(() => useLevelUpToast())
  await settle()
  host.render()

  serve(2, [[2, 5_000]])
  emit({ moduleId: 'leveling', seq: 2 })
  await settle()
  host.render()
  await settle()
  assert.deepEqual(toasts, ['Level 2!'])

  serve(3, [[2, 1_000], [3, 2_000], [2, 5_000], [4, 6_000]])
  emit({ moduleId: MODULE_WORLD_CHANGED, seq: -1 })
  host.render()
  await settle()
  host.render()
  await settle()
  assert.deepEqual(toasts, ['Level 2!'], 'joined history seeds silently')

  serve(4, [[2, 1_000], [3, 2_000], [2, 5_000], [4, 6_000], [5, 7_000]])
  emit({ moduleId: 'leveling', seq: 4 })
  await settle()
  host.render()
  await settle()
  assert.deepEqual(toasts, ['Level 2!', 'Level 5!'])
  host.unmount()
})
