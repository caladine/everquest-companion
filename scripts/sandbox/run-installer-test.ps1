# run-installer-test.ps1 - the installer test in Windows Sandbox, from the HOST.
#
#   powershell -ExecutionPolicy Bypass -File scripts\sandbox\run-installer-test.ps1 [-Tag community-<v>]
#
# Needs Windows 11 Pro or Enterprise with the feature Containers-DisposableClientVM. Without it, and
# for an agent at a release, use .github/workflows/installer-test.yml: the same checks on a GitHub
# runner (docs/community/agent/areas/app-build.md, "Trying the installer on a clean machine").
#
# With -Tag it tests that published release and the update to it (fetch-release.ps1). Without, it
# tests the newest installer under release/: a fresh install only, no update.
#
# It closes a stale sandbox (one instance per PC), starts installer-test.wsb with this clone's paths,
# keeps its window off the primary monitor without taking the focus, waits for the result, closes the
# sandbox and exits 0 on PASS, 1 on anything else. The window handling is sandbox-lifecycle.ps1.
#
# ASCII only (installer-lib.ps1).

[CmdletBinding()]
param(
  # The published release to test, community-x.y.z. Empty: the newest build under release/.
  [string]$Tag = '',
  # Minimize instead of parking on a second monitor, even if one is available.
  [switch]$Minimize,
  # Give up waiting for results after this long.
  [int]$TimeoutSeconds = 2400,
  # Leave the VM running after the results land (for poking at it by hand).
  [switch]$KeepOpen
)

$ErrorActionPreference = 'Stop'
$sandboxDir = $PSScriptRoot
$repoRoot = (Resolve-Path (Join-Path $sandboxDir '..\..')).Path
$resultsDir = Join-Path $sandboxDir 'results'
$inputDir = Join-Path $resultsDir 'input'
$resultFile = Join-Path $resultsDir 'result.txt'
$wsb = Join-Path $resultsDir 'run.wsb'

. (Join-Path $PSScriptRoot 'sandbox-lifecycle.ps1')
. (Join-Path $PSScriptRoot 'installer-lib.ps1')

Write-Host "=== installer test (Windows Sandbox) ==="

# --- 1. Pre-flight -----------------------------------------------------------------
if (-not (Test-Path "$env:SystemRoot\System32\WindowsSandbox.exe")) {
  throw 'this PC has no Windows Sandbox; use .github/workflows/installer-test.yml'
}
if (Stop-Sandbox) { Write-Host 'pre-flight: closed a stale Windows Sandbox instance' }

# results/ is gitignored but for its .gitkeep; only what an earlier run left is cleared.
foreach ($old in $inputDir, $resultFile, $wsb) {
  if (Test-Path $old) { Remove-Item -Recurse -Force -Confirm:$false -LiteralPath $old }
}
New-Item -ItemType Directory -Force -Path $inputDir | Out-Null

if ($Tag) { & (Join-Path $PSScriptRoot 'fetch-release.ps1') -Tag $Tag -Dir $inputDir }
else {
  $releaseDir = Join-Path $repoRoot 'release'
  $setup = Get-ChildItem -Path $releaseDir -Recurse -Filter (Get-InstallerName '*') -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $setup) { throw "no $(Get-InstallerName '*') under $releaseDir - run 'npm run dist' to completion first, or pass -Tag" }
  Write-Host "installer: $($setup.FullName), built $($setup.LastWriteTime.ToString('o'))"
  Copy-Item -LiteralPath $setup.FullName -Destination $inputDir
  @{ version = ($setup.BaseName -replace '^.*-Setup-', ''); previous = '' } | ConvertTo-Json |
    Set-Content -Encoding ASCII -Path (Join-Path $inputDir 'versions.json')
}

$template = [IO.File]::ReadAllText((Join-Path $sandboxDir 'installer-test.wsb'))
$filled = $template.Replace('@SANDBOX@', [Security.SecurityElement]::Escape($sandboxDir)).
  Replace('@FIXTURES@', [Security.SecurityElement]::Escape((Join-Path $repoRoot 'tests\fixtures')))
[IO.File]::WriteAllText($wsb, $filled)

# --- 2. Launch + park --------------------------------------------------------------
Start-SandboxRun -Wsb $wsb -Minimize:$Minimize | Out-Null

# --- 3. Wait for results, re-asserting placement (the VM window likes to re-raise) ---
Wait-SandboxResult -ResultFile $resultFile -TimeoutSeconds $TimeoutSeconds -Minimize:$Minimize | Out-Null

# --- 4. Teardown + verdict ---------------------------------------------------------
if (-not $KeepOpen) {
  if (Stop-Sandbox) { Write-Host 'teardown: sandbox closed' }
}
else { Write-Host 'teardown: -KeepOpen set, VM left running' }

if (-not (Test-Path $resultFile)) {
  Write-Host "RESULT: FAIL - no $resultFile after $TimeoutSeconds s (harness never reported)"
  exit 1
}
$content = Get-Content $resultFile
$content | ForEach-Object { Write-Host $_ }
if ($content -contains 'RESULT: PASS') { exit 0 }
exit 1
