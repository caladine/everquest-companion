// ============================================================================
// THE CROSS-PLATFORM WORKFLOW STAYS INFORMATIONAL (Linux and Mac plan, phase 0).
// ============================================================================
//
// `.github/workflows/xplat-ci.yml` runs the engine, typecheck, unit and e2e tests on Linux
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
    assert.match(job, /^ {4}continue-on-error: true$/m, `${name} a red Linux job must not turn the run red`)
    assert.match(job, /^ {4}permissions:\n {6}contents: read\n(?! {6})/m, `${name} read-only token`)
  }
  assert.equal(/^[^#\n]*macos/m.test(yml), false, 'no Mac job while there is no Mac version (owner, 2026-12-28)')
  assert.equal(/secrets\.|contents: write|gh release/.test(yml), false, 'no secret, no write token, publishes nothing')
})

test('it runs by hand and on main_community pushes, never on a tag', () => {
  assert.match(yml, /^on:\n {2}workflow_dispatch:\n {2}push:\n {4}branches: \[main_community\]\n {4}paths:\n/m)
  assert.equal(/^\s*tags(-ignore)?:/m.test(yml), false, 'no tag trigger')
})

// THE LINUX BETA'S OWN WORKFLOW (community-linux.yml) adds files to a release whose Windows run is over. It
// starts by itself since 2026-12-28 (0.1.88 and 0.1.89 went out without Linux files while it was by hand).
// The owner's condition stands: it must never be able to break or delay a Windows release.
test('the Linux beta workflow starts after a green Windows release or by hand, and only its publish job can write', () => {
  const linux = read('.github', 'workflows', 'community-linux.yml')
  assert.match(
    linux,
    /^on:\n {2}workflow_run:\n {4}workflows: \[community-release\]\n {4}types: \[completed\]\n {2}workflow_dispatch:\n {4}inputs:\n/m
  )
  // The name `workflows:` matches is the Windows workflow's own `name:`.
  assert.match(read('.github', 'workflows', 'community-release.yml'), /^name: community-release$/m)
  assert.equal(/^ {2}(push|schedule|workflow_call|release|pull_request\w*):/m.test(linux), false, 'a run of its own')
  assert.match(linux, /workflow_run\.conclusion == 'success' &&\n +github\.event\.workflow_run\.event == 'push' &&/)
  assert.match(linux, /^permissions: \{\}$/m)
  const [build, publish] = linux.slice(linux.indexOf('\n  build:\n')).split('\n  publish:\n')
  assert.match(build, /^ {4}permissions:\n {6}contents: read\n(?! {6})/m, 'the job that runs npm cannot write')
  assert.equal(/secrets\./.test(build), false)
  assert.match(publish, /^ {4}needs: build\n {4}if: \$\{\{ github\.event_name == 'workflow_run' \|\| inputs\.publish \}\}$/m)
  assert.equal(/npm |npx /.test(publish), false, 'the job that can write runs no dependency code')
  // The tag comes from an event or a person: an env var in a shell, never text inside a `run:` (one line or
  // block), and its shape is checked before the first checkout uses it.
  const expressions = linux.split('\n').filter((l) => !l.startsWith('#') && l.includes('${{'))
  for (const line of expressions) {
    assert.match(line, /^(run-name|\s+(TAG|WINDOWS_SHA|GH_TOKEN|ref|if)): |^ {6}\$\{\{ github\.event_name/, line)
  }
  assert.equal(build.indexOf('[[ "$TAG" =~ ^community-') < build.indexOf('actions/checkout@'), true)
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

test('the release skill promotes only a release with every platform on it, and ends with the check over all of them', () => {
  const skill = read('.claude', 'skills', 'community-release', 'SKILL.md')
  assert.match(skill, /release-complete\.sh --tag "community-\$v" --staged &&\ngh release edit "community-\$v" .*--latest/)
  assert.equal(skill.match(/^gh release edit .*--latest/gm)?.length, 1, 'one place promotes')
  assert.match(skill.slice(skill.indexOf('\n## 6. After\n')), /^bash scripts\/community\/release-complete\.sh --tag "community-\$v"$/m)

  const check = read('scripts', 'community', 'release-complete.sh')
  assert.match(check, /^Windows\|everquest-companion-ce-Setup-@V@\.exe\|test\.yml\|SHA256SUMS\.txt\|/m)
  assert.match(check, /^Linux\|everquest-companion-ce-@V@-x86_64\.AppImage\|test-linux\.yml\|SHA256SUMS-linux\.txt\|/m)
  assert.equal(/gh release|gh workflow|--method|-X /.test(check), false, 'it only reads')

  // release-tag.sh finds the Linux run by the title the workflow gives it.
  assert.match(read('.github', 'workflows', 'community-linux.yml'), /^run-name: community-linux \$\{\{/m)
  assert.match(read('scripts', 'community', 'release-tag.sh'), /displayTitle == \\"community-linux \$tag\\"/)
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
