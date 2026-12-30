// The harness of the wiki-delta.sh tests: the real script in a throwaway repo with npx, powershell and gh
// replaced by stubs, so no wiki, no GitHub and no real tool is ever reached.
import { test } from 'node:test'
import { execFile, execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const COMMUNITY = fileURLToPath(new URL('../scripts/community/', import.meta.url))
const LEDGER = 'docs/community/wiki-usage/ledger.jsonl'
/** Git's own bash on Windows: a bare `bash` there can be WSL's. */
export const BASH = process.platform === 'win32' ? resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe') : 'bash'

// Each scrape-delta run appends one ledger line of its own, as wikiLedger.ts does, and changes the data.
const NPX = `#!/usr/bin/env bash
case "$*" in
  *scrape-delta.mts*)
    n=$(cat "$HARNESS/count" 2>/dev/null || echo 0); n=$((n + 1)); echo $n > "$HARNESS/count"
    echo "{\\"run\\":$n}" >> ${LEDGER}
    case "$*" in *--dry-run*) ;; *) echo $n > data.txt ;; esac ;;
esac
echo "$*" >> "$HARNESS/npx.log"
if [ -n "\${INTERRUPT_AT:-}" ]; then case "$*" in *"$INTERRUPT_AT"*) kill -INT "$HARNESS_PID"; exit 0 ;; esac; fi
if [ -n "\${FAIL_AT:-}" ]; then case "$*" in *"$FAIL_AT"*) exit 1 ;; esac; fi
exit 0
`
// The junctions, as plain folders in the throwaway repo.
const POWERSHELL = `#!/usr/bin/env bash
for t in "$HARNESS"/repo/.claude/worktrees/delta-*/; do
  links=("$t"node_modules "$t"scripts/sources/cache/{items,mobs,rendered,eoz})
  case "$*" in *New-Item*) mkdir -p "\${links[@]}" ;; *Delete*) rmdir "\${links[@]}" ;; esac
done
exit 0
`
const NOTHING = '#!/usr/bin/env bash\nexit 0\n'
// Notes each call, and fails the one FAIL_CACHE names (sync or push).
const WIKI_CACHE = `#!/usr/bin/env bash
echo "$1" >> "$HARNESS/cache.log"
[ "$1" != "\${FAIL_CACHE:-}" ]
`
const KNOWN_REDS = '#!/usr/bin/env bash\n[ -z "${RED_GATE:-}" ]\n'
const QUEST_REVIEW = `#!/usr/bin/env bash
[ "$1" != status ] || [ -z "\${MOVED:-}" ] || echo "AI override whose page moved: A Quest"
`
// Refuses to start unless the stubs are the tools the script will find.
const START = `export HARNESS=$(cd "$1" && pwd); shift
export PATH="$HARNESS/bin:$PATH" TMPDIR="$HARNESS" HARNESS_PID=$$
for t in npx powershell gh; do [ "$(command -v $t)" = "$HARNESS/bin/$t" ] || { echo "stub $t not in place"; exit 99; }; done
cd "$HARNESS/repo" && exec bash scripts/community/wiki-delta.sh "$@"
`

export class Harness {
  readonly dir = mkdtempSync(join(tmpdir(), 'wiki-delta-'))
  readonly repo = join(this.dir, 'repo')

  constructor() {
    const put = (file: string, text: string): void => {
      mkdirSync(dirname(join(this.dir, file)), { recursive: true })
      writeFileSync(join(this.dir, file), text)
      chmodSync(join(this.dir, file), 0o755)
    }
    put('bin/npx', NPX)
    put('bin/powershell', POWERSHELL)
    put('bin/gh', NOTHING)
    if (process.platform !== 'win32') put('bin/cygpath', '#!/usr/bin/env bash\necho "$2"\n')
    put('start.sh', START)
    for (const f of ['wiki-delta.sh', 'wiki-delta-ledger.sh']) {
      put(`repo/scripts/community/${f}`, '')
      copyFileSync(join(COMMUNITY, f), join(this.repo, 'scripts/community', f))
    }
    for (const [f, text] of [['wiki-cache.sh', WIKI_CACHE], ['known-reds.sh', KNOWN_REDS], ['quest-review.sh', QUEST_REVIEW], ['delta-gate.sh', NOTHING]]) {
      put(`repo/scripts/community/${f}`, text)
    }
    put(`repo/${LEDGER}`, '{"run":"old"}\n')
    put('repo/data.txt', '0\n')
    put('repo/.gitignore', 'node_modules/\nscripts/sources/cache/\n.claude/worktrees/\n')
    put('repo/scripts/sources/cache/items/x', 'x')
    put('repo/scripts/sources/cache/mobs/x', 'x')
    this.git('init', '-q', '-b', 'main_community')
    for (const [k, v] of [['user.name', 'test'], ['user.email', 'test@example.invalid'], ['core.autocrlf', process.platform === 'win32' ? 'true' : 'false'], ['commit.gpgsign', 'false']]) this.git('config', k, v)
    this.git('add', '-A')
    this.git('commit', '-q', '-m', 'start')
  }

  git(...args: string[]): string {
    return execFileSync('git', args, { cwd: this.repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  }

  run(args: string[] = [], env: Record<string, string> = {}): Promise<{ code: number; out: string }> {
    return new Promise((done) => {
      execFile(BASH, [join(this.dir, 'start.sh').replaceAll('\\', '/'), this.dir.replaceAll('\\', '/'), ...args], { env: { ...process.env, ...env } }, (err, stdout, stderr) => {
        done({ code: err === null ? 0 : Number(err.code ?? -1), out: stdout + stderr })
      })
    })
  }

  /** The runs in main_community's committed ledger. */
  landed(): unknown[] {
    return runsIn(this.git('show', `main_community:${LEDGER}`))
  }

  /** The runs in the side files. */
  saved(): unknown[] {
    const dir = join(this.repo, '.claude/worktrees/.wiki-ledger')
    return existsSync(dir) ? readdirSync(dir).flatMap((f) => runsIn(readFileSync(join(dir, f), 'utf8'))) : []
  }

  /** What wiki-cache.sh was asked for, in order. */
  cacheCalls(): string[] {
    const log = join(this.dir, 'cache.log')
    return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
  }

  trees(): string[] {
    return readdirSync(join(this.repo, '.claude/worktrees')).filter((d) => d.startsWith('delta-'))
  }

  clean(): boolean {
    return this.git('status', '--porcelain') === ''
  }

  done(): void {
    rmSync(this.dir, { recursive: true, force: true, maxRetries: 5 })
  }
}

const runsIn = (text: string): unknown[] => text.split(/\r?\n/).filter((l) => l !== '').map((l) => (JSON.parse(l) as { run: unknown }).run)

export function scenario(name: string, body: (h: Harness) => Promise<void>): void {
  test(name, async (t) => {
    const h = new Harness()
    t.after(() => h.done())
    await body(h)
  })
}
