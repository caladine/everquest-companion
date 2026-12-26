// TAILING A CHARACTER WHEN THE SETTINGS FILE CANNOT BE WRITTEN (fork #9, phase R4):
// `src/main/sessionTail.ts`, the seam `session.ts tailCharacter` goes through.
//
// The settings write of an attach threw (disk full, config.json read-only or held by another
// program) and `tailCharacter` rejected before it signalled that the world was rebuilt. The engine
// attached anyway through its fallback target and went live; the app never learned its own world
// had landed, and no read was ever served. `session.ts` imports Electron, so the two halves are
// handed in here, and that `tailCharacter` uses the seam is read from its source.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { storeThenSignal } from '../src/main/sessionTail'
import { createProgressStore } from '../src/renderer/src/features/posky/progressStore'
import type { ProgressState } from '../src/shared/types'

test('A THROWING STORE WRITE STILL SENDS THE WORLD-REBUILT SIGNAL, and the error is said, not thrown', () => {
  const order: string[] = []
  const failures: unknown[] = []
  const diskFull = Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' })
  assert.doesNotThrow(() => {
    storeThenSignal({
      store: () => {
        order.push('store')
        throw diskFull
      },
      signal: () => order.push('signal'),
      tell: () => order.push('tell'),
      failed: (err) => failures.push(err)
    })
  })
  assert.deepEqual(order, ['store', 'signal', 'tell'])
  assert.deepEqual(failures, [diskFull])
})

test('a store that works is followed by one signal and says nothing', () => {
  const order: string[] = []
  storeThenSignal({
    store: () => order.push('store'),
    signal: () => order.push('signal'),
    tell: () => order.push('tell'),
    failed: () => order.push('failed')
  })
  assert.deepEqual(order, ['store', 'signal', 'tell'], 'the windows are told after the character is on record')
})

test('`tailCharacter` GOES THROUGH THE SEAM, and calls neither half beside it', () => {
  const source = readFileSync(new URL('../src/main/session.ts', import.meta.url), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
  const start = source.indexOf('export async function tailCharacter(picked: CharacterRef): Promise<boolean> {')
  assert.ok(start >= 0, 'tailCharacter is gone')
  const tail = source.slice(start, source.indexOf('\n}', start))
  assert.match(tail, /const store = \(\): void => \{\s*batchStore\(\(\) => \{\s*attachCharacter\(ref\)/)
  assert.match(tail, /const signal = \(\): void => \{\s*sendWorldRebuilt\(ref\)/)
  assert.match(tail, /storeThenSignal\(\{\s*store,\s*signal,\s*tell,\s*failed: \(err\) => \{\s*logError\('main:attachCharacter', err\)/)
  // A bare `batchStore` beside the seam would throw past the signal again.
  assert.equal((tail.match(/batchStore\(/g) ?? []).length, 1)
  assert.equal((tail.match(/sendWorldRebuilt\(ref\)/g) ?? []).length, 1)
})

test('a signal that throws is not swallowed: only the store is allowed to fail', () => {
  assert.throws(
    () => {
      storeThenSignal({
        store: () => undefined,
        signal: () => {
          throw new Error('the window is gone')
        },
        tell: () => undefined,
        failed: () => undefined
      })
    },
    /the window is gone/
  )
})

// A character switch pushed the new character's progress BEFORE `onCharacter`, while the window still
// held the last character's turn-ins, and its turn-in watch saved them into the new character's record.
test('A SWITCH NEVER PAIRS THE NEW PROGRESS WITH THE LAST CHARACTER-S TURN-INS', () => {
  const heard: { progress?: (p: ProgressState) => void; character?: (c: null) => void } = {}
  let turnIns: string | null = 'A'
  const store = createProgressStore(() => ({
    getProgress: () => new Promise<ProgressState>(() => undefined),
    onProgress: (cb) => {
      heard.progress = cb
      return () => undefined
    },
    onInventoryReload: () => () => undefined,
    onCharacter: (cb) => {
      heard.character = cb
      return () => undefined
    }
  }))
  // The always-mounted watch: it writes what the log shows whenever it holds both halves.
  const pairs: string[] = []
  store.subscribe(() => {
    if (store.current() !== null && turnIns !== null) pairs.push(turnIns)
  })
  const progressOfB = {} as ProgressState
  storeThenSignal({
    store: () => undefined,
    signal: () => {
      turnIns = null // moduleStore drops every held module on `onCharacter`
      heard.character?.(null)
    },
    tell: () => heard.progress?.(progressOfB),
    failed: () => undefined
  })
  assert.deepEqual(pairs, [])
  assert.equal(store.current(), progressOfB, 'the new progress still arrives')
})

test('the startup reads push nothing themselves; `tailCharacter` tells what they found, last', () => {
  const source = readFileSync(new URL('../src/main/session.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const body = (name: string): string => {
    const start = source.indexOf(`function ${name}(`)
    assert.ok(start >= 0, `${name} is gone`)
    return source.slice(start, source.indexOf('\n}', start))
  }
  for (const name of ['loadAchievementsNow', 'loadFactionsNow']) {
    const pushes = body(name).match(/^.*sendToMain\(.*$/gm) ?? []
    assert.deepEqual(pushes, ["  if (why === 'watch') sendToMain(IPC.onProgress, getProgress(activeCharId()))"], name)
  }
  assert.match(body('loadInventoryNow'), /if \(why === 'startup'\) \{\s*inventoryAtAttach = read[^\n]*\s*return\s*\}\s*sendToMain\(IPC\.onInventoryReload, read\)/)
  assert.match(body('tailCharacter'), /const tell = \(\): void => \{\s*if \(inventoryAtAttach\) sendToMain\(IPC\.onInventoryReload, inventoryAtAttach\)\s*sendToMain\(IPC\.onProgress, getProgress\(activeCharId\(\)\)\)/)
})
