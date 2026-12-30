// wiki-delta.sh uploads the page caches once on every way out after the delta refreshed them (2026-12-30: the stop
// for moved overrides and the red gate left GitHub's copy a delta behind, and the next PC pulled old pages).
import { describe } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { scenario } from './wikiDeltaFixture.mts'

const NOT_UPLOADED = /THE WIKI CACHES WERE NOT UPLOADED[^]*wiki-cache\.sh push/

describe('wiki-delta.sh pushes the page caches', { concurrency: 5 }, () => {
  const once: [name: string, args: string[], env: Record<string, string>, code: number, says: RegExp][] = [
    ['a run that merged', [], {}, 0, /Done\. main_community at/],
    ['--no-merge', ['--no-merge'], {}, 0, /Stopped before the gate and merge/],
    ['the stop for moved overrides', [], { MOVED: '1' }, 0, /1 quest override\(s\) moved/],
    ['--no-merge with moved overrides', ['--no-merge'], { MOVED: '1' }, 0, /Stopped before the gate and merge/],
    ['a red gate', [], { RED_GATE: '1' }, 1, /the gate is red/],
    ['a failed check of the data', [], { FAIL_AT: 'validate-data' }, 1, /STOP: validate-data failed/],
    ['an interrupt after the delta', [], { INTERRUPT_AT: 'data-diff' }, 130, /./]
  ]
  for (const [name, args, env, code, says] of once) {
    scenario(`${name}: once`, async (h) => {
      const r = await h.run(args, env)
      assert.equal(r.code, code, r.out)
      assert.match(r.out, says)
      assert.deepEqual(h.cacheCalls(), ['sync', 'push'], r.out)
      assert.doesNotMatch(r.out, NOT_UPLOADED)
    })
  }

  scenario('a dry run: never, and it does not touch the caches', async (h) => {
    const r = await h.run(['--dry-run'])
    assert.equal(r.code, 0, r.out)
    assert.deepEqual(h.cacheCalls(), [])
    assert.ok(!existsSync(join(h.repo, '.git/wiki-cache-unpushed')))
  })

  scenario('a delta that failed part way: never, and the caches are marked as not pushed', async (h) => {
    const r = await h.run([], { FAIL_AT: '--titles-from-compare' })
    assert.equal(r.code, 1, r.out)
    assert.deepEqual(h.cacheCalls(), ['sync'])
    assert.ok(existsSync(join(h.repo, '.git/wiki-cache-unpushed')))
  })

  scenario('a failure before the delta: never', async (h) => {
    const r = await h.run([], { FAIL_AT: 'gen-stamped.mts scripts/eoz-import' })
    assert.equal(r.code, 1, r.out)
    assert.deepEqual(h.cacheCalls(), ['sync'])
    assert.ok(!existsSync(join(h.repo, '.git/wiki-cache-unpushed')))
  })

  scenario('caches that could not be checked: the run stops before any work', async (h) => {
    const r = await h.run([], { FAIL_CACHE: 'sync' })
    assert.equal(r.code, 1, r.out)
    assert.deepEqual([h.cacheCalls(), existsSync(join(h.repo, '.claude'))], [['sync'], false])
  })

  scenario('a failed upload is a loud note: the merge stands', async (h) => {
    const r = await h.run([], { FAIL_CACHE: 'push' })
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, NOT_UPLOADED)
    assert.deepEqual([h.landed(), h.cacheCalls()], [['old', 1, 2], ['sync', 'push']])
  })

  scenario('a failed upload at a stop: the note, and the exit code is the stop\'s own', async (h) => {
    const moved = await h.run([], { FAIL_CACHE: 'push', MOVED: '1' })
    assert.equal(moved.code, 0, moved.out)
    assert.match(moved.out, NOT_UPLOADED)
  })
})
