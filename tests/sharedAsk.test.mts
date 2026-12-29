// One answer for every reader (src/renderer/src/lib/sharedAsk.ts). The fault it ends: Best in slot had two readers of the
// spellbook export, each with its own copy; the export went, one asked again, and the other's old book kept Strength counted.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSharedAsk } from '../src/renderer/src/lib/sharedAsk'

const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

test('one reader asks again and every reader has the new answer', async () => {
  let file: string[] | null = ['Strength']
  const book = createSharedAsk(() => Promise.resolve({ book: file }))
  const heard = [0, 0]
  book.subscribe(() => { heard[0] += 1 })
  book.subscribe(() => { heard[1] += 1 })
  book.ask()
  await settled()
  assert.deepEqual(book.snapshot(), { book: ['Strength'] })
  file = null
  book.ask()
  await settled()
  assert.deepEqual(book.snapshot(), { book: null }, 'the export is gone for both')
  assert.deepEqual(heard, [2, 2])
})

test('asks of one moment are one read; a later one reads afresh', async () => {
  let reads = 0
  const shared = createSharedAsk(() => Promise.resolve({ n: (reads += 1) }))
  shared.ask()
  shared.ask()
  await settled()
  assert.equal(reads, 1)
  shared.ask()
  await settled()
  assert.deepEqual([reads, shared.snapshot()], [2, { n: 2 }])
})

test('an older read that comes back last is dropped, and so is an answer that is nobody\'s; clear forgets', async () => {
  const replies: ((v: string | null) => void)[] = []
  const shared = createSharedAsk<string>(() => new Promise((r) => { replies.push(r) }))
  shared.ask()
  await settled()
  shared.ask()
  await settled()
  replies[1]('new')
  replies[0]('old')
  await settled()
  assert.equal(shared.snapshot(), 'new')
  shared.ask()
  await settled()
  replies[2](null)
  await settled()
  assert.equal(shared.snapshot(), 'new')
  shared.clear()
  assert.equal(shared.snapshot(), null)
})
