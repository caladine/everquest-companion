// ============================================================================
// THE INSTALLER TEST (.github/workflows/installer-test.yml, scripts/sandbox/).
// ============================================================================
//
// It installs, updates and REMOVES the real app and deletes its settings folder, so what matters most is that
// it refuses every machine that is not thrown away afterwards. The rest is held here because the test itself
// runs only at a release: the names it looks for are the app's own, the workflow can only read, and its helpers
// answer right. Its helpers run here in Windows PowerShell 5.1, the one Windows Sandbox has; the test itself never does.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const DIR = resolve('scripts', 'sandbox')
const read = (...parts: string[]): string => readFileSync(join(...parts), 'utf8').replace(/\r\n/g, '\n')
const script = read(DIR, 'installer-test.ps1')
const yml = read('.github', 'workflows', 'installer-test.yml')
const windowsOnly = { skip: process.platform !== 'win32' }

const LIB = join(DIR, 'installer-lib.ps1')
/** Run PowerShell with the helpers loaded; its output, or the error it ended with. */
function ps(code: string, env: NodeJS.ProcessEnv = process.env): { status: number | null; out: string; err: string } {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `$ErrorActionPreference = 'Stop'; . '${LIB}'; ${code}`], { encoding: 'utf8', env })
  return { status: r.status, out: r.stdout.trim().replace(/\r\n/g, '\n'), err: r.stderr }
}

test('only a GitHub-hosted runner or Windows Sandbox counts as a machine to throw away', windowsOnly, () => {
  const asks = [
    ["-UserName 'WDAGUtilityAccount'", 'True'],
    ["-UserName 'runneradmin' -GitHubActions 'true' -RunnerEnvironment 'github-hosted'", 'True'],
    ["-UserName 'player'", 'False'],
    ["-UserName 'player' -GitHubActions 'true'", 'False'],
    ["-UserName 'player' -GitHubActions 'true' -RunnerEnvironment 'self-hosted'", 'False'],
    ["-UserName 'player' -RunnerEnvironment 'github-hosted'", 'False']
  ]
  const { out, err } = ps(asks.map(([ask]) => `Test-DisposableMachine ${ask}`).join('; '))
  assert.deepEqual(out.split('\n'), asks.map(([, want]) => want), err)
})

test('the guard comes before anything that touches the machine, with no way past it', () => {
  const guard = script.indexOf('if (-not (Test-DisposableMachine -UserName $env:USERNAME -GitHubActions $env:GITHUB_ACTIONS -RunnerEnvironment $env:RUNNER_ENVIRONMENT)) {')
  assert.notEqual(guard, -1)
  assert.match(script.slice(guard, guard + 400), /\n {2}exit 2\n\}\n/)
  const before = script
    .slice(script.indexOf('[CmdletBinding()]'), guard)
    .split('\n')
    .filter((l) => l !== '')
  assert.deepEqual(before, [
    '[CmdletBinding()]',
    'param(',
    "  [string]$Dir = '',",
    "  [string]$GameLog = '',",
    "  [string]$ResultFile = '',",
    "  [string]$FeedUrl = ''",
    ')',
    "$ErrorActionPreference = 'Stop'",
    ". (Join-Path $PSScriptRoot 'installer-lib.ps1')"
  ])
})

test('every sandbox script is ASCII and parses in Windows PowerShell 5.1, and holds no personal path', windowsOnly, () => {
  const files = readdirSync(DIR).filter((f) => /\.(ps1|wsb)$/.test(f))
  assert.equal(files.length, 6, files.join(', '))
  for (const f of files) {
    const text = read(DIR, f)
    assert.equal([...text].every((c) => c.charCodeAt(0) < 128), true, `${f} is not ASCII`)
    assert.equal(/C:\\Users\\(?!Public\\)/i.test(text), false, `${f} names somebody's folder`)
  }
  const { out, err } = ps(
    `Get-ChildItem '${DIR}' -Filter *.ps1 | ForEach-Object { $e = $null; $null = [Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$null, [ref]$e); $e | ForEach-Object { "$($_.Extent.File): $($_.Message)" } }; 'done'`
  )
  assert.equal(out, 'done', err)
})

test('it looks for the names this app is installed under', () => {
  const builder = read('electron-builder.yml')
  const value = (key: string): string => new RegExp(`^ *${key}: (.+)$`, 'm').exec(builder)?.[1] ?? 'missing'
  const said = (name: string): string => new RegExp(`^\\$${name} = '([^']+)'`, 'm').exec(script)?.[1] ?? 'missing'
  const pkg = JSON.parse(read('package.json')) as { name: string }
  assert.equal(said('PackageName'), pkg.name)
  assert.equal(said('ExeName'), value('executableName'))
  assert.equal(said('ProductName'), value('productName'))
  assert.equal(said('ProductName'), value('shortcutName'))
  const channel = read('src', 'main', 'channel.ts')
  assert.equal(said('PackageName'), /^const PROD_DIR_NAME = '([^']+)'/m.exec(channel)?.[1])
  assert.equal(said('StoreFile'), `${/^export const STORE_NAME = '([^']+)'/m.exec(channel)?.[1] ?? ''}.json`)
  const artifact = value('artifactName').replace('${version}', '$Version').replace('${ext}', 'exe')
  assert.equal(read(LIB).includes(`return "${artifact}"`), true, artifact)
  // The feed the updated app must be back on is the shipped one.
  assert.match(value('url'), /\/releases\/latest\/download\/$/)
})

test('what it asks the app for is still on the bridge', () => {
  const preload = readdirSync(join('src', 'preload')).map((f) => read('src', 'preload', f)).join('\n')
  const asked = new Set([...script.matchAll(/window\.eq\.(\w+)\(/g)].map((m) => m[1]))
  assert.deepEqual([...asked].sort(), ['checkForUpdates', 'closeWindow', 'getAppVersion', 'getUiScale', 'getUpdateStatus', 'installUpdate', 'setAutoUpdate', 'setUiScale'])
  for (const name of asked) assert.match(preload, new RegExp(`^ {2}${name}: `, 'm'), name)
})

test('the workflow runs by hand only, reads only, and takes the tag as an env var', () => {
  assert.match(yml, /^on:\n {2}workflow_dispatch:\n {4}inputs:\n/m)
  assert.equal(/^ {2}(push|schedule|workflow_run|workflow_call|release|pull_request\w*):/m.test(yml), false)
  assert.match(yml, /^permissions: \{\}$/m)
  assert.equal(yml.match(/permissions:\n {6}contents: read\n(?! {6})/g)?.length, 1)
  assert.equal(/: write|npm |npx |self-hosted/.test(yml.replace(/^#.*$/gm, '')), false)
  assert.match(yml, /^ {4}runs-on: windows-latest$/m)
  for (const line of yml.split('\n').filter((l) => !l.startsWith('#') && l.includes('${{'))) {
    assert.match(line, /^(run-name|\s+(GH_TOKEN|TAG|FROM|if)): /, line)
  }
  for (const [, action] of yml.matchAll(/uses: (\S+)/g)) assert.match(action, /@[0-9a-f]{40}$/)
  // What it checks out is there.
  assert.match(yml, /^ {12}scripts\/sandbox\/\n {12}tests\/fixtures\/e2e-combat\.log$/m)
  assert.equal(existsSync(join('tests', 'fixtures', 'e2e-combat.log')), true)
  assert.match(yml, /run: \.\/scripts\/sandbox\/fetch-release\.ps1 .*\n[\s\S]*run: \.\/scripts\/sandbox\/installer-test\.ps1 /)
})

test('the release skill gives the command, and Latest still waits for it', () => {
  const skill = read('.claude', 'skills', 'community-release', 'SKILL.md')
  const command = skill.indexOf('gh workflow run installer-test.yml --repo kaltinril/everquest-companion --ref main_community -f tag="community-$v"')
  assert.notEqual(command, -1)
  assert.equal(command < skill.indexOf('\ngh release edit "community-$v"'), true)
})

test('the release to update from: Latest when older, else the newest older one, by number', windowsOnly, () => {
  const tags = "'community-0.1.9', 'community-0.1.89', 'community-0.1.88', 'wiki-cache', 'community-0.1.100'"
  const pick = (tag: string, latest: string): string => `Get-PreviousTag -Tag '${tag}' -Tags ${tags} -Latest '${latest}'`
  const { out, err } = ps(
    [
      pick('community-0.1.100', 'community-0.1.88'), // 0.1.89 was never marked Latest
      pick('community-0.1.89', 'community-0.1.89'),
      pick('community-0.1.88', 'community-0.1.100'),
      `try { ${pick('community-0.1.9', '')} } catch { 'none' }`,
      "try { Get-TagVersion 'community-0.1.9; calc' } catch { 'refused' }"
    ].join('; ')
  )
  assert.deepEqual(out.split('\n'), ['community-0.1.88', 'community-0.1.88', 'community-0.1.9', 'none', 'refused'], err)
})

test('the checksum, the feed address and the uninstall command are read right', windowsOnly, () => {
  const sha = 'a'.repeat(64)
  const { out, err } = ps(
    [
      `Get-ExpectedSha256 -SumsText "${sha} *x-1.exe\`r\`n" -FileName 'x-1.exe'`,
      `try { Get-ExpectedSha256 -SumsText '${sha}  x-2.exe' -FileName 'x-1.exe' } catch { 'not named' }`,
      "Set-FeedUrl -Yml \"provider: generic`nurl: https://a/latest/`nchannel: test`n\" -Url 'https://b/tag/'",
      "try { Set-FeedUrl -Yml 'channel: test' -Url 'https://b/' } catch { 'no url line' }",
      "$c = Split-CommandLine '\"C:\\A b\\Uninstall X.exe\" /currentuser'; \"$($c.Exe)|$($c.Rest)\""
    ].join('; ')
  )
  assert.deepEqual(
    out.split('\n').filter((l) => l !== ''),
    [sha, 'not named', 'provider: generic', 'url: https://b/tag/', 'channel: test', 'no url line', 'C:\\A b\\Uninstall X.exe|/currentuser'],
    err
  )
})

// The app's pages speak the DevTools protocol; so does `node --inspect`, which opens no window.
test('it can ask a page a question: a value, a promise, a long answer, a throw', windowsOnly, async () => {
  const child = spawn(process.execPath, ['--inspect=127.0.0.1:0', '-e', "console.log('up'); setInterval(() => {}, 1000)"], { stdio: ['ignore', 'pipe', 'pipe'] })
  try {
    const port = await new Promise<string>((done, fail) => {
      let said = ''
      child.stderr.on('data', (d: Buffer) => {
        said += d.toString()
        const at = /ws:\/\/127\.0\.0\.1:(\d+)\//.exec(said)
        if (at) done(at[1])
      })
      child.on('exit', () => fail(new Error(said)))
    })
    const { out, err } = ps(
      [
        `$t = @(Get-DebugTargets ${port}); "$($t.Count) target"`,
        '$u = $t[0].webSocketDebuggerUrl',
        "Invoke-Page -SocketUrl $u -Js '1.25'",
        "Invoke-Page -SocketUrl $u -Js 'Promise.resolve(true)'",
        "(Invoke-Page -SocketUrl $u -Js '\"x\".repeat(200000)').Length",
        "try { Invoke-Page -SocketUrl $u -Js 'missing.thing' } catch { 'threw' }",
        "try { Invoke-Page -SocketUrl $u -Js 'new Promise(() => {})' -TimeoutSeconds 1 } catch { 'gave up' }"
      ].join('; ')
    )
    assert.deepEqual(out.split('\n'), ['1 target', '1.25', 'True', '200000', 'threw', 'gave up'], err)
  } finally {
    child.kill()
  }
})
