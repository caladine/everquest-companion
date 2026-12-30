// wiki-cache.sh: a pull never costs the caches it replaces, and the note of which upload a clone holds is never
// newer than its pages (2026-12-30). The real script in a throwaway repo; `gh` is a stub over a folder that stands
// for the release, so GitHub and the real caches are never reached.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BASH } from './wikiDeltaFixture.mts'

const SCRIPT = fileURLToPath(new URL('../scripts/community/wiki-cache.sh', import.meta.url))
const DIRS = ['items', 'mobs', 'rendered', 'eoz']
const OLD = Object.fromEntries(DIRS.map((d) => [d, 'old']))
const NEW = Object.fromEntries(DIRS.map((d) => [d, 'new']))
const [T1, T2, T3] = ['2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z', '2026-01-03T00:00:00Z']

// $HARNESS/release: the asset and `at`, its upload time. An upload is stamped T2, another PC's push T3.
const GH = `#!/usr/bin/env bash
r="$HARNESS/release"; a="$r/wiki-cache.tar.gz"
echo "$*" >> "$HARNESS/gh.log"
other_pc() { echo other > "$a"; echo ${T3} > "$r/at"; }
case "$1 $2" in
  "auth status") exit 0 ;;
  "api "*) [ -z "\${FAIL_API:-}" ] || exit 1; [ -f "$a" ] || exit 0; echo "$(cat "$r/at") sha256:$(sha256sum < "$a" | cut -d' ' -f1)" ;;
  "release view") [ -f "$a" ] ;;
  "release download")
    [ -z "\${FAIL_DOWNLOAD:-}" ] || exit 1
    while [ "$1" != --dir ]; do shift; done
    cp "$a" "$2/" && { [ -z "\${OTHER_PC:-}" ] || other_pc; } ;;
  "release upload"|"release create")
    [ -z "\${FAIL_UPLOAD:-}" ] || exit 1
    cp "\${!#}" "$a" && echo ${T2} > "$r/at" && { [ -z "\${OTHER_PC:-}" ] || other_pc; } ;;
  *) echo "gh stub: $*" >&2; exit 98 ;;
esac
`
// The real mv, but for call MV_FAIL (or every call from MV_FAIL_FROM on), and an interrupt after call MV_INT.
const MV = `#!/usr/bin/env bash
n=$(($(cat "$HARNESS/mv" 2>/dev/null || echo 0) + 1)); echo $n > "$HARNESS/mv"
[ $n != "\${MV_FAIL:-0}" ] && [ $n -lt "\${MV_FAIL_FROM:-99}" ] || { echo "mv: refused" >&2; exit 1; }
command -p mv "$@" || exit 1
[ $n != "\${MV_INT:-0}" ] || kill -INT "$HARNESS_PID"
`
// Refuses to start unless the stub is the gh the script will find.
const START = `export HARNESS=$(cd "$1" && pwd); from=$2; shift 2
export PATH="$HARNESS/bin:$PATH" TMPDIR="$HARNESS/tmp" HARNESS_PID=$$
for t in gh mv; do [ "$(command -v $t)" = "$HARNESS/bin/$t" ] || { echo "stub $t not in place"; exit 99; }; done
cd "$HARNESS/$from" && exec bash scripts/community/wiki-cache.sh "$@"
`

class CacheHarness {
  readonly dir = mkdtempSync(join(tmpdir(), 'wiki-cache-'))
  readonly repo = join(this.dir, 'repo')
  readonly cache = join(this.repo, 'scripts/sources/cache')

  constructor() {
    this.put('bin/gh', GH)
    this.put('bin/mv', MV)
    this.put('start.sh', START)
    this.put('repo/scripts/community/wiki-cache.sh', '')
    copyFileSync(SCRIPT, join(this.repo, 'scripts/community/wiki-cache.sh'))
    this.put('repo/scripts/sources/cache/quests/committed', 'x')
    this.put('repo/.gitignore', DIRS.map((d) => `scripts/sources/cache/${d}\n`).join(''))
    mkdirSync(join(this.dir, 'tmp'))
    mkdirSync(join(this.dir, 'release'))
    this.git('init', '-q')
    this.git('add', '-A')
    this.git('-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'start')
  }

  put(file: string, text: string): void {
    mkdirSync(dirname(join(this.dir, file)), { recursive: true })
    writeFileSync(join(this.dir, file), text)
    chmodSync(join(this.dir, file), 0o755)
  }

  git(...args: string[]): void {
    execFileSync('git', args, { cwd: this.repo, stdio: 'ignore' })
  }

  /** This clone's caches, each folder one page saying `text`. */
  local(text: string, dirs = DIRS): this {
    for (const d of dirs) this.put(`repo/scripts/sources/cache/${d}/page`, text)
    return this
  }

  /** The release's archive, uploaded at `at`. */
  release(text: string, at = T1, dirs = DIRS): this {
    for (const d of dirs) this.put(`pack/${d}/page`, text)
    execFileSync(BASH, ['-c', `tar -czf - -C pack ${dirs.join(' ')} > release/wiki-cache.tar.gz`], { cwd: this.dir })
    rmSync(join(this.dir, 'pack'), { recursive: true })
    this.put('release/at', at)
    return this
  }

  note(name: 'wiki-cache-stamp' | 'wiki-cache-unpushed', text: string): this {
    this.put(`repo/.git/${name}`, text)
    return this
  }

  stamp(): string | null {
    const f = join(this.repo, '.git/wiki-cache-stamp')
    return existsSync(f) ? readFileSync(f, 'utf8').trim() : null
  }

  unpushed(): boolean {
    return existsSync(join(this.repo, '.git/wiki-cache-unpushed'))
  }

  /** What each cache folder's page says. */
  pages(): Record<string, string> {
    return Object.fromEntries(DIRS.filter((d) => existsSync(join(this.cache, d))).map((d) => [d, readFileSync(join(this.cache, d, 'page'), 'utf8')]))
  }

  /** Temporary files a run left, beside the caches or in the temp folder. */
  left(): string[] {
    return [...readdirSync(this.cache).filter((f) => f.startsWith('.')), ...readdirSync(join(this.dir, 'tmp'))]
  }

  gh(what: string): number {
    return readFileSync(join(this.dir, 'gh.log'), 'utf8').split('\n').filter((l) => l.startsWith(what)).length
  }

  run(args: string[], env: Record<string, string> = {}, from = 'repo'): Promise<{ code: number; out: string }> {
    return new Promise((done) => {
      execFile(BASH, [join(this.dir, 'start.sh').replaceAll('\\', '/'), this.dir.replaceAll('\\', '/'), from, ...args], { env: { ...process.env, ...env } }, (err, stdout, stderr) => {
        done({ code: err === null ? 0 : Number(err.code ?? -1), out: stdout + stderr })
      })
    })
  }
}

function scenario(name: string, body: (h: CacheHarness) => Promise<void>, skip = false): void {
  test(name, { skip }, async (t) => {
    const h = new CacheHarness()
    t.after(() => rmSync(h.dir, { recursive: true, force: true, maxRetries: 5 }))
    await body(h)
  })
}

/** A pull that failed cost nothing: the old caches, the old note, no temporary file. */
function untouched(h: CacheHarness, out: string): void {
  assert.deepEqual([h.pages(), h.stamp(), h.left()], [OLD, 'T0', []], out)
}

describe('wiki-cache.sh pull', { concurrency: 5 }, () => {
  scenario('a new PC gets the caches and notes their upload', async (h) => {
    const r = await h.release('new').run(['pull'])
    assert.equal(r.code, 0, r.out)
    assert.deepEqual([h.pages(), h.stamp(), h.left()], [NEW, T1, []])
    const again = await h.release('newer', T2).run(['pull'])
    assert.deepEqual([again.code, h.pages()], [0, NEW], 'without --force caches that are here stay')
  })

  scenario('--force replaces them, and a cache the archive lacks stays', async (h) => {
    h.local('old').note('wiki-cache-unpushed', '').release('new', T1, ['items', 'mobs', 'eoz'])
    const r = await h.run(['pull', '--force'])
    assert.equal(r.code, 0, r.out)
    assert.deepEqual([h.pages(), h.stamp(), h.unpushed(), h.left()], [{ ...NEW, rendered: 'old' }, T1, false, []])
  })

  scenario('a push from another PC during the download is not taken for the one we hold', async (h) => {
    const r = await h.local('old').release('new').run(['pull', '--force'], { OTHER_PC: '1' })
    assert.equal(r.code, 0, r.out)
    assert.deepEqual([h.pages(), h.stamp()], [NEW, T1])
  })

  scenario('a corrupt archive', async (h) => {
    h.local('old').note('wiki-cache-stamp', 'T0').release('new')
    const asset = join(h.dir, 'release/wiki-cache.tar.gz')
    const bytes = readFileSync(asset)
    writeFileSync(asset, bytes.subarray(0, bytes.length - 20))
    const r = await h.run(['pull', '--force'])
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /does not unpack/)
    untouched(h, r.out)
  })

  scenario('an archive without mobs', async (h) => {
    const r = await h.local('old').note('wiki-cache-stamp', 'T0').release('new', T1, ['items', 'eoz']).run(['pull', '--force'])
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /does not hold the item and mob caches/)
    untouched(h, r.out)
  })

  scenario('a failed download, and a release that cannot be read', async (h) => {
    h.local('old').note('wiki-cache-stamp', 'T0').release('new')
    for (const env of [{ FAIL_DOWNLOAD: '1' }, { FAIL_API: '1' }]) {
      const r = await h.run(['pull', '--force'], env)
      assert.equal(r.code, 1, r.out)
      untouched(h, r.out)
    }
  })

  scenario('a swap that fails at its first, a middle or its last move puts the old caches back', async (h) => {
    h.local('old').note('wiki-cache-stamp', 'T0').release('new')
    for (const n of [1, 4, 8]) {
      rmSync(join(h.dir, 'mv'), { force: true })
      const r = await h.run(['pull', '--force'], { MV_FAIL: String(n) })
      assert.equal(r.code, 1, r.out)
      assert.match(r.out, /old caches are back in place/)
      untouched(h, `move ${n}: ${r.out}`)
    }
  })

  scenario('an interrupt in the middle of the swap puts them back too', async (h) => {
    const r = await h.local('old').note('wiki-cache-stamp', 'T0').release('new').run(['pull', '--force'], { MV_INT: '3' })
    assert.equal(r.code, 130, r.out)
    untouched(h, r.out)
  })

  scenario('when even putting back fails, the old caches are kept and named', async (h) => {
    const r = await h.local('old').release('new').run(['pull', '--force'], { MV_FAIL_FROM: '2' })
    assert.equal(r.code, 1, r.out)
    const [folder] = h.left()
    assert.match(r.out, new RegExp(`could NOT put every old cache back.*${folder.replaceAll('.', '\\.')}/old`))
    assert.equal(readFileSync(join(h.cache, folder, 'old/items/page'), 'utf8'), 'old')
  })

  scenario('a cache a program holds open (Windows refuses the rename)', async (h) => {
    h.local('old').note('wiki-cache-stamp', 'T0').release('new')
    const fd = openSync(join(h.cache, 'mobs/page'), 'r')
    const r = await h.run(['pull', '--force'])
    closeSync(fd)
    assert.equal(r.code, 1, r.out)
    untouched(h, r.out)
  }, process.platform !== 'win32')

  scenario('a link is never replaced nor followed, and a worktree is refused', async (h) => {
    h.local('old').note('wiki-cache-stamp', 'T0').release('new')
    h.git('worktree', 'add', '-q', '../tree')
    for (const d of DIRS) symlinkSync(join(h.cache, d), join(h.dir, 'tree/scripts/sources/cache', d), 'junction')
    for (const cmd of [['pull', '--force'], ['sync'], ['push']]) {
      const r = await h.run(cmd, {}, 'tree')
      assert.equal(r.code, 1, r.out)
      assert.match(r.out, /from the main clone/)
    }
    renameSync(join(h.cache, 'mobs'), join(h.dir, 'elsewhere'))
    symlinkSync(join(h.dir, 'elsewhere'), join(h.cache, 'mobs'), 'junction')
    const r = await h.run(['pull', '--force'])
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /is a link/)
    untouched(h, r.out)
    assert.equal(h.gh('release'), 0)
  })
})

describe('wiki-cache.sh sync', { concurrency: 5 }, () => {
  scenario('up to date: nothing is downloaded, unpushed changes or not', async (h) => {
    h.local('old').note('wiki-cache-stamp', T1).release('new')
    assert.equal((await h.run(['sync'])).code, 0)
    const r = await h.note('wiki-cache-unpushed', '').run(['sync'])
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /never pushed/)
    assert.deepEqual([h.pages(), h.gh('release download'), h.unpushed()], [OLD, 0, true])
  })

  scenario('the release is newer: it is taken', async (h) => {
    const r = await h.local('old').note('wiki-cache-stamp', T1).release('new', T2).run(['sync'])
    assert.equal(r.code, 0, r.out)
    assert.deepEqual([h.pages(), h.stamp(), h.left()], [NEW, T2, []])
  })

  scenario('no note of what is here: the release\'s are taken, and it says so', async (h) => {
    const r = await h.local('old').release('new').run(['sync'])
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /no note of which upload/)
    assert.deepEqual([h.pages(), h.stamp()], [NEW, T1])
  })

  scenario('changes never pushed and a newer release: it stops, and --force is the way on', async (h) => {
    h.local('old').note('wiki-cache-stamp', T1).note('wiki-cache-unpushed', '').release('new', T2)
    const r = await h.run(['sync'])
    assert.equal(r.code, 1, r.out)
    assert.deepEqual([h.pages(), h.stamp(), h.unpushed()], [OLD, T1, true])
    assert.equal((await h.run(['pull', '--force'])).code, 0)
    assert.deepEqual([h.pages(), h.stamp(), h.unpushed()], [NEW, T2, false])
  })

  scenario('a release that cannot be read, or holds no archive: it stops', async (h) => {
    h.local('old').note('wiki-cache-stamp', 'T0')
    for (const env of [{}, { FAIL_API: '1' }]) {
      const r = await h.run(['sync'], env)
      assert.equal(r.code, 1, r.out)
      untouched(h, r.out)
    }
  })
})

describe('wiki-cache.sh push', { concurrency: 5 }, () => {
  scenario('the archive goes up and its own upload time is noted', async (h) => {
    h.local('old').note('wiki-cache-unpushed', '').release('new')
    const r = await h.run(['push'])
    assert.equal(r.code, 0, r.out)
    assert.deepEqual([h.stamp(), h.unpushed(), h.left()], [T2, false, []])
    for (const d of DIRS) rmSync(join(h.cache, d), { recursive: true })
    assert.equal((await h.run(['pull'])).code, 0)
    assert.deepEqual(h.pages(), OLD, 'what went up is what was here')
  })

  scenario('the first push makes the release', async (h) => {
    const r = await h.local('old').run(['push'])
    assert.equal(r.code, 0, r.out)
    assert.deepEqual([h.gh('release create'), h.stamp()], [1, T2])
  })

  scenario('a push another PC\'s push followed at once is not noted as the newest', async (h) => {
    const r = await h.local('old').note('wiki-cache-stamp', T1).release('new').run(['push'], { OTHER_PC: '1' })
    assert.equal(r.code, 0, r.out)
    assert.deepEqual([h.stamp(), h.left()], [null, []])
  })

  scenario('a failed push changes no note', async (h) => {
    const r = await h.local('old').note('wiki-cache-stamp', 'T0').note('wiki-cache-unpushed', '').release('new').run(['push'], { FAIL_UPLOAD: '1' })
    assert.equal(r.code, 1, r.out)
    assert.ok(h.unpushed())
    untouched(h, r.out)
  })

  scenario('without mobs nothing is pushed', async (h) => {
    const r = await h.local('old', ['items']).run(['push'])
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /no item and mob caches/)
  })
})
