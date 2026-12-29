// macRelease.test.mts: the Mac files of a release (community-mac.yml, community-mac-chip.yml, publish-mac.sh). Held here:
// Windows, Linux and Latest never wait for Mac, one chip never waits for the other, and the checksum file is right in
// whatever order the chips finish. publish-mac.sh and release-complete.sh run for real, against a stand-in for `gh` and `curl`.

import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n')
const code = (path: string): string => read(path).replace(/^\s*#.*$/gm, '')
const RUN = '.github/workflows/community-mac.yml'
const CHIP = '.github/workflows/community-mac-chip.yml'

// ---- the workflows

test('the Mac run starts after a green Windows release or by hand, for both chips, and one never stops the other', () => {
  const yml = read(RUN)
  assert.match(
    yml,
    /^on:\n {2}workflow_run:\n {4}workflows: \[community-release\]\n {4}types: \[completed\]\n {2}workflow_dispatch:\n {4}inputs:\n/m
  )
  assert.equal(/^ {2}(push|schedule|workflow_call|release|pull_request\w*):/m.test(yml), false)
  assert.match(yml, /workflow_run\.conclusion == 'success' &&\n +github\.event\.workflow_run\.event == 'push' &&\n +github\.event\.workflow_run\.head_repository\.full_name == github\.repository/)
  assert.match(yml, /^ {6}publish:\n(?: {8}.*\n)* {8}default: false$/m, 'by hand it adds nothing unless asked')
  assert.match(yml, /^ {6}fail-fast: false$/m)
  assert.match(yml, /\|\| '\[\{"os":"macos-15","chip":"arm64"\},\{"os":"macos-15-intel","chip":"x64"\}\]'\) \}\}$/m, 'both, unless one is asked for')
  // Building and publishing are one call per chip. As two matrix jobs here, publishing would wait for both builds.
  assert.match(yml, /^ {4}uses: \.\/\.github\/workflows\/community-mac-chip\.yml$/m)
  assert.equal(yml.match(/^ {2}\w+:\n {4}name:/gm)?.length, 1)
  assert.equal(/^concurrency:|^ {4}concurrency:/m.test(yml), false, 'a chip waiting for a machine must not block a retry')
})

test('only the Mac publish job can write, and it runs no npm and nothing of the app', () => {
  const yml = read(CHIP)
  assert.match(yml, /^on:\n {2}workflow_call:\n/m)
  for (const file of [RUN, CHIP]) assert.match(read(file), /^permissions: \{\}$/m)
  const [build, publish] = yml.slice(yml.indexOf('\n  build:\n')).split('\n  publish:\n')
  assert.match(build, /^ {4}permissions:\n {6}contents: read\n(?! {6})/m)
  assert.equal(/secrets\.|GH_TOKEN|: write/.test(build), false)
  assert.match(publish, /^ {4}needs: build\n {4}if: \$\{\{ inputs\.publish && inputs\.tag != '' \}\}$/m)
  assert.match(publish, /^ {4}permissions:\n {6}contents: write\n {6}actions: read\n(?! {6})/m)
  assert.equal(/npm |npx |node |\.app\b/.test(publish), false)
  assert.match(publish, /cancel-in-progress: false/)
  assert.equal(/secrets\.(?!GITHUB_TOKEN)|secrets: inherit/.test(code(RUN) + code(CHIP)), false, 'no secret of ours')
})

test('the Mac build is of the release`s tag, checked before it is used, and never pasted into a script', () => {
  const yml = read(CHIP)
  const build = yml.slice(yml.indexOf('\n  build:\n'), yml.indexOf('\n  publish:\n'))
  const at = (needle: string): number => {
    assert.ok(build.includes(needle), needle)
    return build.indexOf(needle)
  }
  assert.ok(at('[[ "$TAG" =~ ^community-[0-9]+') < at('actions/checkout@'))
  assert.ok(at("format('refs/tags/{0}', inputs.tag)") < at('"$here" = "$WINDOWS_SHA"'))
  assert.ok(at('"$TAG" = "community-$version"') < at('run: npm ci'))
  assert.ok(at('mac-smoke.mts') < at('actions/upload-artifact@'))
  for (const line of yml.split('\n').filter((l) => !l.startsWith('#') && l.includes('${{'))) {
    assert.match(line, /^\s+(TAG|CHIP|PUBLISH|WINDOWS_SHA|GH_TOKEN|ref|if|runs-on|name|group): /, line)
  }
})

test('the Mac workflows pin the same actions as the Linux one', () => {
  const pins = (file: string): string[] => [...new Set(read(file).match(/uses: actions\/\S+/g))].sort()
  assert.deepEqual(pins(CHIP), pins('.github/workflows/community-linux.yml'))
  for (const pin of pins(CHIP)) assert.match(pin, /@[0-9a-f]{40}$/)
})

test('nothing in the Windows or Linux release names Mac, so nothing can wait for it', () => {
  const files = [
    ...readdirSync(join(ROOT, '.github/workflows')).filter((f) => !f.startsWith('community-mac')).map((f) => `.github/workflows/${f}`),
    ...['publish-release.sh', 'publish-linux.sh', 'verify-release.sh', 'release-gate.sh', 'release-tag.sh'].map((f) => `scripts/community/${f}`)
  ]
  for (const file of files) assert.equal(/community-mac|publish-mac|\.dmg|-mac-|dist:mac/.test(read(file)), false, file)
})

test('the Mac publisher leaves the notes, Latest and every other platform`s file alone', () => {
  const script = code('scripts/community/publish-mac.sh')
  assert.equal(/release (edit|create|delete)|delete-asset|--latest|-X |--method|latest-mac|test-mac/.test(script), false)
  const uploads = script.split('\n').filter((l) => l.includes('gh release upload'))
  assert.equal(uploads.length, 2)
  // What it may replace: its own checksum file, and an app file whose upload broke off.
  assert.deepEqual(uploads.filter((l) => l.includes(' --clobber')).map((l) => l.includes('$sums')), [true])
})

test('the names the publisher looks for are the ones the Mac package gets', () => {
  const yml = read('electron-builder.yml')
  assert.match(yml.slice(yml.indexOf('\nmac:\n')), /^ {2}artifactName: everquest-companion-ce-\$\{version\}-mac-\$\{arch\}\.\$\{ext\}$/m)
  assert.match(code('scripts/community/publish-mac.sh'), /^app="everquest-companion-ce-\$version-mac"/m)
  assert.match(code('scripts/community/release-complete.sh'), /name="everquest-companion-ce-\$version-mac-\$\{chip#\*\|\}\.\$ext"/)
})

// ---- the scripts, against a stand-in for GitHub

/** Git's own bash on Windows: a bare `bash` there can be WSL's. */
const BASH = process.platform === 'win32' ? resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe') : 'bash'
const V = '0.1.91'
const TAG = `community-${V}`
const SUMS = 'SHA256SUMS-mac.txt'
const sha = (text: string | Buffer): string => createHash('sha256').update(text).digest('hex')
const macFile = (chip: string, ext: string): string => `everquest-companion-ce-${V}-mac-${chip}.${ext}`

// $FAKE/assets holds the release. A file under $FAKE/broken is one whose upload broke off.
const GH = `#!/usr/bin/env bash
echo "$*" >>"$FAKE/log"
case "$1 $2" in
  'release view') echo false ;;
  'run list') cat "$FAKE/run" ;;
  'api '*latest) echo community-0.1.90 ;;
  'api '*)
    case "$4" in *draft*) echo 'false false'; exit ;; esac
    for f in "$FAKE"/assets/*; do
      s=$(sha256sum "$f" | cut -d' ' -f1); n=$(basename "$f"); z=
      case "$4" in *.size*) z="$(wc -c <"$f" | tr -d ' ') " ;; esac
      echo "$n uploaded \${z}sha256:$s"
    done
    for f in "$FAKE"/broken/*; do [ -e "$f" ] && echo "$(basename "$f") starter null"; done; true ;;
  'release upload')
    f=$6; n=$(basename "$f")
    [ -e "$FAKE/refuse" ] && { echo 'HTTP 502' >&2; exit 1; }
    if [ -e "$FAKE/assets/$n" ] || [ -e "$FAKE/broken/$n" ]; then [ "$7" = --clobber ] || { echo exists >&2; exit 1; }; fi
    rm -f "$FAKE/broken/$n"; cp "$f" "$FAKE/assets/$n" ;;
  *) echo "unexpected: $*" >&2; exit 1 ;;
esac
`
const CURL = `#!/usr/bin/env bash
for u in "$@"; do :; done
[ -e "$FAKE/assets/\${u##*/}" ] || exit 22
cat "$FAKE/assets/\${u##*/}"
`

interface Fake {
  dir: string
  run: (script: string, ...args: string[]) => { status: number | null; out: string }
  publish: (chip: string, contents?: string) => { status: number | null; out: string }
  has: (name: string) => boolean
  text: (name: string) => string
  put: (name: string, text: string) => void
}

function fakeGitHub(t: TestContext): Fake {
  const dir = mkdtempSync(join(tmpdir(), 'mac-release-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const d of ['bin', 'assets', 'broken']) mkdirSync(join(dir, d))
  writeFileSync(join(dir, 'bin', 'gh'), GH, { mode: 0o755 })
  writeFileSync(join(dir, 'bin', 'curl'), CURL, { mode: 0o755 })
  writeFileSync(join(dir, 'run'), 'completed/success\n')
  const put = (name: string, text: string): void => writeFileSync(join(dir, 'assets', name), text)
  put(`everquest-companion-ce-Setup-${V}.exe`, 'windows')
  put('test.yml', 'feed')
  const run: Fake['run'] = (script, ...args) => {
    const env = { ...process.env, FAKE: dir.replace(/\\/g, '/'), PUBLISH_MAC_WAIT: '0' }
    // Set inside bash: Git's puts its own folders, with a real curl, in front of the PATH it is given.
    const r = spawnSync(BASH, ['-c', 'PATH="$(cd "$FAKE/bin" && pwd):$PATH" exec bash "$@"', 'bash', `scripts/community/${script}`, ...args], { cwd: ROOT, encoding: 'utf8', env })
    return { status: r.status, out: r.stdout + r.stderr }
  }
  const publish: Fake['publish'] = (chip, contents = 'first') => {
    const files = join(dir, `built-${chip}`)
    mkdirSync(files, { recursive: true })
    for (const ext of ['dmg', 'zip']) writeFileSync(join(files, macFile(chip, ext)), `${contents} ${chip} ${ext}`)
    return run('publish-mac.sh', '--tag', TAG, '--chip', chip, '--dir', files.replace(/\\/g, '/'), '--publish')
  }
  return { dir, run, publish, put, has: (n) => existsSync(join(dir, 'assets', n)), text: (n) => readFileSync(join(dir, 'assets', n), 'utf8') }
}

/** The checksum file names exactly the Mac files on the release, each with its real checksum. */
function sumsAreRight(gh: Fake, chips: string[]): void {
  const want = chips.flatMap((c) => ['dmg', 'zip'].map((e) => macFile(c, e))).map((n) => `${sha(gh.text(n))}  ${n}\n`)
  assert.equal(gh.text(SUMS), want.join(''))
}

test('one chip alone is published with its own checksums, and the other can follow later', (t) => {
  const gh = fakeGitHub(t)
  const first = gh.publish('x64')
  assert.equal(first.status, 0, first.out)
  assert.equal(gh.has(macFile('arm64', 'dmg')), false)
  sumsAreRight(gh, ['x64'])
  const second = gh.publish('arm64')
  assert.equal(second.status, 0, second.out)
  sumsAreRight(gh, ['arm64', 'x64'])
  assert.equal(gh.text(`everquest-companion-ce-Setup-${V}.exe`) + gh.text('test.yml'), 'windowsfeed')
})

test('a repeated run keeps the published app files, though it built other bytes', (t) => {
  const gh = fakeGitHub(t)
  gh.publish('arm64')
  const again = gh.publish('arm64', 'second')
  assert.equal(again.status, 0, again.out)
  assert.equal(gh.text(macFile('arm64', 'dmg')), 'first arm64 dmg')
  sumsAreRight(gh, ['arm64'])
})

test('a repeated run finishes a publish that broke off, and mends the checksum file', (t) => {
  const gh = fakeGitHub(t)
  gh.publish('arm64')
  rmSync(join(gh.dir, 'assets', macFile('arm64', 'zip')))
  writeFileSync(join(gh.dir, 'broken', macFile('arm64', 'zip')), '')
  gh.put(SUMS, 'wrong')
  const again = gh.publish('arm64', 'second')
  assert.equal(again.status, 0, again.out)
  assert.equal(gh.text(macFile('arm64', 'dmg')), 'first arm64 dmg')
  assert.equal(gh.text(macFile('arm64', 'zip')), 'second arm64 zip')
  sumsAreRight(gh, ['arm64'])
})

test('it stops, adding nothing, without both files, a finished Windows release, or a proper tag', (t) => {
  const gh = fakeGitHub(t)
  const stops = (r: { status: number | null; out: string }, why: RegExp): void => {
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, why)
    assert.equal(readdirSync(join(gh.dir, 'assets')).some((n) => /mac/.test(n)), false)
  }
  const empty = join(gh.dir, 'empty')
  mkdirSync(empty)
  const args = (tag: string, chip: string): string[] => ['--tag', tag, '--chip', chip, '--dir', empty.replace(/\\/g, '/'), '--publish']
  stops(gh.run('publish-mac.sh', ...args(TAG, 'arm64')), /expected one .*-mac-arm64\.dmg/)
  stops(gh.run('publish-mac.sh', ...args('v1.0.0', 'arm64')), /--tag must be/)
  stops(gh.run('publish-mac.sh', ...args(TAG, 'x86_64')), /--chip must be/)
  writeFileSync(join(gh.dir, 'run'), 'completed/failure\n')
  stops(gh.publish('arm64'), /Windows release run .* 'completed\/failure'/)
  rmSync(join(gh.dir, 'assets', 'test.yml'))
  stops(gh.publish('arm64'), /has no test\.yml/)
})

test('an upload GitHub refuses turns the Mac run red', (t) => {
  const gh = fakeGitHub(t)
  writeFileSync(join(gh.dir, 'refuse'), '')
  assert.notEqual(gh.publish('arm64').status, 0)
})

test('the release check reports Mac files and counts none of them', (t) => {
  const gh = fakeGitHub(t)
  // A whole Windows and Linux release.
  const linux = 'everquest-companion-ce-x86_64.AppImage'
  const exe = `everquest-companion-ce-Setup-${V}.exe`
  gh.put(linux, 'linux')
  gh.put(`${exe}.blockmap`, 'map')
  gh.put('SHA256SUMS.txt', `${sha('windows')}  ${exe}\n`)
  gh.put('SHA256SUMS-linux.txt', `${sha('linux')}  ${linux}\n`)
  const feed = (app: string, size: number): string => `version: ${V}\nfiles:\n  - url: ${app}\n    size: ${String(size)}\npath: ${app}\n`
  gh.put('test.yml', feed(exe, 7))
  gh.put('test-linux.yml', feed(linux, 5))
  const check = (): string => {
    const r = gh.run('release-complete.sh', '--tag', TAG, '--staged')
    assert.equal(r.status, 0, r.out)
    assert.match(r.out, /^READY TO PROMOTE: /m)
    return r.out
  }
  assert.equal(check().match(/^info: Mac .* is not on /gm)?.length, 4)
  gh.publish('arm64')
  const one = check()
  assert.equal(one.match(/^info: Mac \(Apple Silicon\): .* and its checksum$/gm)?.length, 2)
  assert.equal(one.match(/^info: Mac \(Intel\): .* is not on /gm)?.length, 2)
  gh.put(SUMS, 'wrong')
  assert.equal(check().match(/^info: Mac .* does not match it$/gm)?.length, 2)
  // Windows missing still fails, Mac files or not.
  rmSync(join(gh.dir, 'assets', exe))
  assert.equal(gh.run('release-complete.sh', '--tag', TAG, '--staged').status, 1)
})
