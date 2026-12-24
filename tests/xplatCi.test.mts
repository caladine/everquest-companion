// ============================================================================
// THE CROSS-PLATFORM WORKFLOW STAYS INFORMATIONAL (Linux and Mac plan, phase 0).
// ============================================================================
//
// `.github/workflows/xplat-ci.yml` runs the engine, typecheck, unit and e2e tests on Linux and macOS
// (docs/community/plans/2026-12-22-linux-mac.md). During the beta a red there must never hold a
// Windows release back, so: every job is continue-on-error, it never runs on a tag, it publishes
// nothing, and no release workflow or script names it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (...parts: string[]): string => readFileSync(join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n')

// Plain text, as the other workflow tests read theirs (enginePackaging, speechRuntimePack): the
// repo declares no YAML parser, and the checks are about lines a reader can see.
const yml = read('.github', 'workflows', 'xplat-ci.yml')
/** Each job's block: from its two-space key to the next one. */
const jobs = yml
  .slice(yml.indexOf('\njobs:\n'))
  .split(/\n(?= {2}[a-z][\w-]*:\n)/)
  .slice(1)

test('the cross-platform workflow is informational: every job continue-on-error, read-only', () => {
  assert.match(yml, /^name: Cross-platform tests \(beta\)$/m)
  assert.match(yml, /^permissions: \{\}$/m)
  assert.equal(jobs.length >= 2, true, 'the unit and e2e jobs')
  for (const job of jobs) {
    const name = job.split('\n')[0].trim()
    assert.match(job, /^ {4}continue-on-error: true$/m, `${name} a red Linux or macOS job must not turn the run red`)
    assert.match(job, /^ {4}permissions:\n {6}contents: read\n(?! {6})/m, `${name} read-only token`)
  }
  assert.equal(/secrets\.|contents: write|gh release/.test(yml), false, 'no secret, no write token, publishes nothing')
})

test('it runs by hand and on main_community pushes, never on a tag', () => {
  assert.match(yml, /^on:\n {2}workflow_dispatch:\n {2}push:\n {4}branches: \[main_community\]\n {4}paths:\n/m)
  assert.equal(/^\s*tags(-ignore)?:/m.test(yml), false, 'no tag trigger')
})

// THE LINUX BETA'S OWN WORKFLOW (community-linux.yml, 2026-12-23) adds files to a release that is already
// out. The owner's condition: it must never be able to break or delay a Windows release.
test('the Linux beta workflow runs by hand only, and only its publish job can write', () => {
  const linux = read('.github', 'workflows', 'community-linux.yml')
  assert.match(linux, /^on:\n {2}workflow_dispatch:\n {4}inputs:\n/m)
  assert.equal(/^ {2}(push|schedule|workflow_run|release|pull_request\w*):/m.test(linux), false, 'nothing starts it but a person')
  assert.match(linux, /^permissions: \{\}$/m)
  const [build, publish] = linux.slice(linux.indexOf('\n  build:\n')).split('\n  publish:\n')
  assert.match(build, /^ {4}permissions:\n {6}contents: read\n(?! {6})/m, 'the job that runs npm cannot write')
  assert.equal(/secrets\./.test(build), false)
  assert.match(publish, /^ {4}needs: build\n {4}if: \$\{\{ inputs\.publish \}\}$/m)
  assert.equal(/npm |npx /.test(publish), false, 'the job that can write runs no dependency code')
  // The tag is typed by a person: it is an env var in a shell, never text inside a `run:`.
  assert.equal(/run:.*\$\{\{/.test(linux), false)
})

test('the Linux publisher never touches a Windows file or Latest, and the Windows release never names it', () => {
  const script = read('scripts', 'community', 'publish-linux.sh')
  assert.equal(/--clobber|delete-asset|--latest|release create|release delete/.test(script), false)
  const uploads = script.split('\n').filter((l) => l.startsWith('gh release upload'))
  assert.equal(uploads.length, 2)
  for (const line of uploads) assert.equal(/Setup|test\.yml/.test(line), false, line)
  for (const parts of [
    ['.github', 'workflows', 'community-release.yml'],
    ['scripts', 'community', 'publish-release.sh'],
    ['scripts', 'community', 'verify-release.sh'],
    ['scripts', 'community', 'release-gate.sh']
  ]) {
    assert.equal(/publish-linux|community-linux/.test(read(...parts)), false, `${parts.join('/')} must not wait on Linux`)
  }
})

test('no release workflow or script waits on it', () => {
  for (const parts of [
    ['.github', 'workflows', 'community-release.yml'],
    ['.github', 'workflows', 'community-cache-seed.yml'],
    ['scripts', 'community', 'publish-release.sh'],
    ['scripts', 'community', 'verify-release.sh'],
    ['scripts', 'community', 'release-gate.sh'],
    ['scripts', 'community', 'known-reds.sh']
  ]) {
    const text = read(...parts)
    assert.equal(/xplat|Cross-platform tests/i.test(text), false, `${parts.join('/')} must not name the cross-platform workflow`)
  }
})
