// The main window's page died twice in a minute: the player is told and gets a way back, and nothing reloads it for
// ever (src/main/pageDied.ts). The wiring, with a page that really dies, is tests/e2e/main-page-dies.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPageDiedNotice, PAGE_DIED_QUESTION } from '../src/main/pageDied'

interface Rig {
  died: () => void
  answer: (button: string | null) => Promise<void>
  fail: () => Promise<void>
  asked: () => number
  did: string[]
}

function rig(): Rig {
  const open: { yes: (r: { response: number }) => void; no: (e: unknown) => void }[] = []
  let asked = 0
  const did: string[] = []
  const died = createPageDiedNotice({
    ask: () => {
      asked += 1
      return new Promise((yes, no) => open.push({ yes, no }))
    },
    reload: () => did.push('reload'),
    quit: () => did.push('quit'),
    failed: (e) => did.push(`failed: ${String(e)}`)
  })
  const turn = (): Promise<void> => new Promise((r) => setImmediate(r))
  return {
    died,
    asked: () => asked,
    did,
    answer: (button) => {
      const response = button === null ? PAGE_DIED_QUESTION.cancelId : PAGE_DIED_QUESTION.buttons.indexOf(button)
      open.shift()?.yes({ response })
      return turn()
    },
    fail: () => {
      open.shift()?.no('no display')
      return turn()
    }
  }
}

test('nothing is reloaded until the player answers, and a second death while asking adds no box', async () => {
  const r = rig()
  r.died()
  r.died()
  assert.equal(r.asked(), 1)
  assert.deepEqual(r.did, [])
  await r.answer('Reload')
  assert.deepEqual(r.did, ['reload'])
})

test('a page that dies again after that reload is asked about again, never reloaded by itself', async () => {
  const r = rig()
  r.died()
  await r.answer('Reload')
  r.died()
  assert.equal(r.asked(), 2)
  assert.deepEqual(r.did, ['reload'])
})

test('Quit quits; closing the box reloads, so no answer leaves the window dead', async () => {
  const r = rig()
  r.died()
  await r.answer('Quit')
  r.died()
  await r.answer(null)
  assert.deepEqual(r.did, ['quit', 'reload'])
})

test('a box that could not be shown is logged, and the next death asks again', async () => {
  const r = rig()
  r.died()
  await r.fail()
  r.died()
  assert.deepEqual(r.did, ['failed: no display'])
  assert.equal(r.asked(), 2)
})

test('the box says what is off and what to do', () => {
  assert.match(PAGE_DIED_QUESTION.detail, /Alert sounds and voices are off/)
  assert.deepEqual(PAGE_DIED_QUESTION.buttons, ['Reload', 'Quit'])
})
