// One user of the wiki session at a time (dropObs/turns.ts; review 2026-12-26): a sign-in the player
// asked for never starts inside a drain step, nor a step inside it. service.ts imports Electron, so its
// use of the turns is pinned as text.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createTurns } from '../src/main/dropObs/turns'

test('a sign-in waits for the step under way, and the step sees it is busy until both have ended', async () => {
  const turns = createTurns()
  const seen: string[] = []
  let endStep = (): void => undefined
  assert.equal(turns.busy(), false)
  const step = turns.run(async () => {
    seen.push('step')
    await new Promise<void>((r) => (endStep = r))
    seen.push('step ended')
    throw new Error('a failed step')
  })
  const signIn = turns.run(async () => {
    seen.push('sign-in')
    return 'signed in'
  })
  const failed = assert.rejects(step)
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(seen, ['step'])
  assert.equal(turns.busy(), true)
  endStep()
  await failed
  assert.equal(await signIn, 'signed in', 'a failed step does not hold it back')
  assert.deepEqual(seen, ['step', 'step ended', 'sign-in'])
  assert.equal(turns.busy(), false)
})

test('service.ts: the drain step and the sign-in both take a turn, and a step skips while one is taken', () => {
  const source = readFileSync(new URL('../src/main/dropObs/service.ts', import.meta.url), 'utf8')
  assert.match(source, /if \(turns\.busy\(\) \|\| !s\.enabled/)
  assert.match(source, /turns\.run\(\(\) => step\(s, key\)\)/)
  assert.match(source, /turns\.run\(\(\) => signInTest\(gen\)\)/)
  assert.equal(source.match(/client\.signIn\(/g)?.length, 1, 'no other sign-in on the shared client')
})
