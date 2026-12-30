// wiki-delta.sh keeps its ledger lines on every way out (2026-12-22: a refresh failed at validate-data and
// 208 requests' lines went with its work tree). The real script runs in a throwaway repo with npx,
// powershell and gh replaced by stubs, so no wiki, no GitHub and no real tool is ever reached.
import { describe } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { scenario } from './wikiDeltaFixture.mts'

describe('wiki-delta.sh ledger lines', { concurrency: 5 }, () => {
  scenario('a failure with the tree kept saves the lines; the next run lands them once', async (h) => {
    const r = await h.run([], { FAIL_AT: 'validate-data' })
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /STOP: validate-data failed/)
    assert.deepEqual(h.saved(), [1, 2])
    assert.deepEqual([h.landed(), h.clean()], [['old'], true], 'the main clone is untouched, so a merge by hand still works')
    // Thrown away, as on 2026-12-22.
    h.git('worktree', 'remove', '--force', `.claude/worktrees/${h.trees()[0]}`)
    const again = await h.run()
    assert.equal(again.code, 0, again.out)
    assert.deepEqual(h.landed(), ['old', 3, 1, 2, 4])
    assert.deepEqual([h.saved(), h.trees(), h.clean()], [[], [], true], 'a run that merged leaves nothing behind')
  })

  scenario('a failure that removes the tree saves the lines first, and a second failure keeps them all', async (h) => {
    const r = await h.run([], { FAIL_AT: '--titles-from-compare' })
    assert.equal(r.code, 1, r.out)
    assert.deepEqual([h.trees(), h.saved()], [[], [1, 2]])
    const again = await h.run(['--no-dry-run'], { FAIL_AT: '--titles-from-compare' })
    assert.equal(again.code, 1, again.out)
    assert.deepEqual([h.trees(), h.saved()], [[], [1, 2, 3]])
  })

  scenario('an interrupt saves the lines', async (h) => {
    const r = await h.run([], { INTERRUPT_AT: 'data-diff' })
    assert.equal(r.code, 130, r.out)
    assert.deepEqual([h.saved(), h.clean()], [[1, 2], true])
    assert.doesNotMatch(readFileSync(join(h.dir, 'npx.log'), 'utf8'), /validate-data/, 'nothing more was started')
  })

  scenario('a branch kept and merged by hand gives no duplicate later', async (h) => {
    const r = await h.run(['--no-merge'])
    assert.equal(r.code, 0, r.out)
    assert.deepEqual(h.saved(), [1, 2])
    const [tree] = h.trees()
    h.git('merge', '--no-ff', '--no-edit', tree)
    h.git('worktree', 'remove', '--force', `.claude/worktrees/${tree}`)
    const again = await h.run()
    assert.equal(again.code, 0, again.out)
    assert.deepEqual(h.landed(), ['old', 1, 2, 3, 4])
    assert.deepEqual(h.saved(), [])
  })

  scenario('without a usable key the run stops before any work', async (h) => {
    const r = await h.run([], { FAIL_AT: 'wiki-key-check' })
    assert.equal(r.code, 1, r.out)
    assert.match(readFileSync(join(h.dir, 'npx.log'), 'utf8'), /^tsx scripts\/community\/wiki-key-check\.mts\n$/)
    assert.ok(!existsSync(join(h.repo, '.claude')))
  })
})
