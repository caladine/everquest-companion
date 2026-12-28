# installer-test.ps1 - install, start, update and remove the real app on a CLEAN, THROWAWAY machine.
#
# The one set of checks for both places it can run:
#   - a GitHub-hosted Windows runner: .github/workflows/installer-test.yml (what an agent uses);
#   - Windows Sandbox, on a PC that has it: run-installer-test.ps1.
# It refuses to start anywhere else (Test-DisposableMachine): it removes the app and its settings.
#
#   -Dir <folder>     holds the installer(s) and versions.json ({ version, previous }); previous is
#                     empty for a local build, and the update phases are then reported as SKIP
#   -GameLog <file>   a character log to put in the game's default folder, so that the app has
#                     something to find and read
#   -ResultFile <f>   also write the report there
#   -FeedUrl <url>    where the tested release's update feed is; default: its own download page
#
# THE PHASES, each from a machine with no app and no settings:
#   1. fresh install, start, silent uninstall;
#   2. the previous release with a changed setting, then the new installer run over it by hand;
#   3. the previous release, whose own updater downloads the new one, then "restart to update";
#   4. the same, applied when the app closes (what most players get).
# Phases 3 and 4 use the real updater on the real release. The one thing changed is the address in
# the installed app-update.yml, because the release under test is not marked Latest yet.
#
# Prints PASS, FAIL or SKIP per check and a RESULT line; exit 0 only when nothing failed, 2 when the
# machine is not one to throw away.
#
# TRAPS:
#   - An NSIS uninstaller copies itself to %TEMP% and the first process exits at once, so its end
#     is polled for (files, uninstall entry, the Un_* process), never assumed from -Wait.
#   - Silent uninstalls must keep the settings; only a person answering No to the question in
#     build/installer.nsh deletes them. That question is not tested here: it needs a click.
#   - The app looks for an update about 45 s after a start. Start-App turns that off at once, so
#     that no phase is updated by the ordinary feed behind the test's back.
# ASCII only, Windows PowerShell 5.1 (installer-lib.ps1).

[CmdletBinding()]
param(
  [string]$Dir = '',
  [string]$GameLog = '',
  [string]$ResultFile = '',
  [string]$FeedUrl = ''
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'installer-lib.ps1')

if (-not (Test-DisposableMachine -UserName $env:USERNAME -GitHubActions $env:GITHUB_ACTIONS -RunnerEnvironment $env:RUNNER_ENVIRONMENT)) {
  Write-Host 'REFUSED: this test removes the app and its settings, so it runs only on a GitHub-hosted runner or in Windows Sandbox.'
  exit 2
}

# The names every install is matched on (docs/community/RELEASING.md, "The name changed; the ids
# did not"); tests/installerTest.test.mts holds them to electron-builder.yml and package.json.
$PackageName = 'everquest-companion-test'
$ExeName = 'EQ Legends Companion TEST'
$ProductName = 'EQ Legends Companion CE'
$StoreFile = 'everquest-companion-progress.json'

$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\$PackageName"
$Exe = Join-Path $InstallDir "$ExeName.exe"
$FeedFile = Join-Path $InstallDir 'resources\app-update.yml'
$UserData = Join-Path $env:APPDATA $PackageName
$UpdaterCache = Join-Path $env:LOCALAPPDATA "$PackageName-updater"
$StartLink = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\$ProductName.lnk"
$DesktopLink = Join-Path ([Environment]::GetFolderPath('Desktop')) "$ProductName.lnk"
$Marker = Join-Path $UserData 'installer-test-marker.txt'
$GameLogs = 'C:\Users\Public\Daybreak Game Company\Installed Games\EverQuest Legends\Logs'
$Port = 9333
$TextSize = 1.25 # a setting the test changes in the app, and looks for after an update

$lines = New-Object System.Collections.Generic.List[string]
$script:failed = 0
function Log([string]$Text) { $lines.Add($Text); Write-Host $Text }
function Check([string]$Name, [bool]$Ok, [string]$Detail = '') {
  $word = 'PASS'
  if (-not $Ok) { $word = 'FAIL'; $script:failed += 1 }
  $tail = ''
  if ($Detail) { $tail = " ($Detail)" }
  Log "$word  $Name$tail"
}

# ---- the machine ----

# Settings -> Apps reads these. The key's name is made from the appId, so ours is found by its name.
# The comma keeps one entry a list: 5.1 has no .Count on a lone registry object.
function Get-UninstallEntries {
  $roots = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
  return , @(Get-ChildItem $roots -ErrorAction SilentlyContinue |
      ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue } |
      Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'EQ Legends Companion*' })
}

function Get-AppProcesses { return , @(Get-Process -Name $ExeName -ErrorAction SilentlyContinue) }

# Only where asking it to close is not possible or did not work.
function Stop-AppHard {
  Get-Process -Name $ExeName, 'engined' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  $null = Wait-Until -Seconds 30 { (Get-AppProcesses).Count -eq 0 -and -not (Test-EngineRunning) }
}
function Test-EngineRunning { return @(Get-Process -Name 'engined' -ErrorAction SilentlyContinue).Count -gt 0 }

function Get-LinkTarget([string]$Link) {
  if (-not (Test-Path $Link)) { return 'missing' }
  return (New-Object -ComObject WScript.Shell).CreateShortcut($Link).TargetPath
}

function Get-InstalledVersion {
  if (-not (Test-Path $Exe)) { return 'none' }
  return (Get-Item -LiteralPath $Exe).VersionInfo.FileVersion
}

function Install-Version([string]$Version) {
  $setup = Join-Path $Dir (Get-InstallerName $Version)
  $run = Start-Process -FilePath $setup -ArgumentList '/S' -PassThru -Wait
  Check "$Version installs silently" ($run.ExitCode -eq 0) "exit $($run.ExitCode)"
}

# Remove it the way Settings -> Apps does, with /S; true once the files, the entry and the
# uninstaller itself are gone.
function Uninstall-App {
  $command = Split-CommandLine ([string](Get-UninstallEntries)[0].UninstallString)
  Start-Process -FilePath $command.Exe -ArgumentList ("$($command.Rest) /S".Trim()) -Wait
  return (Wait-Until -Seconds 90 {
      @(Get-ChildItem $InstallDir -Force -ErrorAction SilentlyContinue).Count -eq 0 -and (Get-UninstallEntries).Count -eq 0 -and
      @(Get-Process -Name 'Un_*' -ErrorAction SilentlyContinue).Count -eq 0
    })
}

function Clear-Machine {
  Stop-AppHard
  if ((Get-UninstallEntries).Count -gt 0) {
    if (-not (Uninstall-App)) { throw 'the machine could not be cleaned: the last install would not go' }
  }
  foreach ($folder in $UserData, $UpdaterCache) {
    if (Test-Path $folder) { Remove-Item -Recurse -Force -LiteralPath $folder }
  }
}

# ---- the app ----

$script:page = ''
function Ask([string]$Js, [int]$TimeoutSeconds = 60) { return Invoke-Page -SocketUrl $script:page -Js $Js -TimeoutSeconds $TimeoutSeconds }

function Start-App {
  $script:page = ''
  Start-Process -FilePath $Exe -ArgumentList "--remote-debugging-port=$Port", '--mute-audio'
  $found = Wait-Until -Seconds 90 {
    $main = @(Get-DebugTargets $Port | Where-Object { $_.type -eq 'page' -and $_.url -like '*/renderer/index.html*' })[0]
    if ($main -and (Invoke-Page -SocketUrl $main.webSocketDebuggerUrl -Js "'eq' in window")) { $script:page = $main.webSocketDebuggerUrl }
    $script:page -ne ''
  }
  if (-not $found) { throw 'the app started no main window in 90 s' }
  $null = Ask 'window.eq.setAutoUpdate(false)'
}

# Close it as its own X does; true when the app and its engine have both gone.
function Close-App {
  $null = Ask 'void setTimeout(() => window.eq.closeWindow(), 200)'
  return (Wait-Until -Seconds 60 { (Get-AppProcesses).Count -eq 0 -and -not (Test-EngineRunning) })
}

# ---- the checks each phase shares ----

function Test-Installed([string]$Version) {
  Check 'the app is in its folder, at this version' ((Get-InstalledVersion) -eq $Version) "$Exe, $(Get-InstalledVersion)"
  Check 'the engine is there' (Test-Path (Join-Path $InstallDir 'resources\engine\engined.exe'))
  Check 'the Start menu shortcut opens it' ((Get-LinkTarget $StartLink) -eq $Exe) (Get-LinkTarget $StartLink)
  $entries = Get-UninstallEntries
  Check 'Windows lists it once in its apps' ($entries.Count -eq 1) "$($entries.Count) entries"
  if ($entries.Count -eq 0) { return }
  $entry = $entries[0]
  Check 'with its name and version' ($entry.DisplayName -eq "$ProductName $Version" -and $entry.DisplayVersion -eq $Version) "$($entry.DisplayName), $($entry.DisplayVersion)"
  Check 'with a publisher' (-not [string]::IsNullOrWhiteSpace([string]$entry.Publisher)) ([string]$entry.Publisher)
  Check 'with its folder' (([string]$entry.InstallLocation).TrimEnd('\') -eq $InstallDir) ([string]$entry.InstallLocation)
  $uninstaller = (Split-CommandLine ([string]$entry.UninstallString)).Exe
  Check 'with an uninstaller that exists' ((Split-Path -Leaf $uninstaller) -eq "Uninstall $ExeName.exe" -and (Test-Path $uninstaller)) $uninstaller
}

# The same proof as scripts/community/linux-smoke.mts: the window opens, the game folder is found,
# and the packaged engine reads the log into it.
function Test-Running([string]$Version) {
  Start-App
  $says = Ask 'window.eq.getAppVersion()'
  Check 'it starts, and says it is this version' ($says -eq $Version) $says
  Check 'the game log is found and shown' (Wait-Until -Seconds 90 { Ask "document.body.innerText.includes('Primitive')" })
  Check 'the packaged engine is running' (Test-EngineRunning)
}

function Install-PreviousWithSettings {
  Clear-Machine
  Install-Version $previous
  Start-App
  $says = Ask 'window.eq.getAppVersion()'
  Check 'the previous release starts' ($says -eq $previous) $says
  $size = Ask "window.eq.setUiScale($TextSize)"
  Check 'a setting is changed in it' ($size -eq $TextSize) "text size $size"
  Set-Content -LiteralPath $Marker -Encoding ASCII -Value 'an update or a silent uninstall must not delete this'
}

function Test-SettingsKept {
  $size = Ask 'window.eq.getUiScale()'
  Check 'the changed setting survived' ($size -eq $TextSize) "text size $size"
  Check 'the settings folder was not emptied' (Test-Path $Marker)
}

function Test-FreshInstall {
  Clear-Machine
  Install-Version $version
  Test-Installed $version
  Check 'the desktop shortcut opens it' ((Get-LinkTarget $DesktopLink) -eq $Exe) (Get-LinkTarget $DesktopLink)
  Test-Running $version
  Check 'closing its window ends the app and its engine' (Close-App)
  Set-Content -LiteralPath $Marker -Encoding ASCII -Value 'a silent uninstall must not delete this'
  $gone = Uninstall-App
  Check 'uninstalling removes the program and its entry' $gone
  Check 'and both shortcuts' (-not (Test-Path $StartLink) -and -not (Test-Path $DesktopLink))
  Check 'and keeps the settings' ((Test-Path $Marker) -and (Test-Path (Join-Path $UserData $StoreFile))) $UserData
}

function Test-InstallOver {
  Install-PreviousWithSettings
  Check 'it closes' (Close-App)
  Remove-Item -LiteralPath $DesktopLink # a player's own choice, which an update must respect
  Install-Version $version
  Test-Installed $version
  Check 'a desktop shortcut the player deleted stays deleted' (-not (Test-Path $DesktopLink))
  Test-Running $version
  Test-SettingsKept
  Check 'it closes' (Close-App)
}

function Test-Updater([switch]$Restart) {
  Install-PreviousWithSettings
  Check 'it closes' (Close-App)
  $text = Set-FeedUrl -Yml ([IO.File]::ReadAllText($FeedFile)) -Url $FeedUrl
  [IO.File]::WriteAllText($FeedFile, $text) # UTF-8 with no BOM
  Start-App
  $null = Ask 'window.eq.setAutoUpdate(true)' # a player's default: install on close
  $null = Ask 'window.eq.checkForUpdates()' 120
  $script:status = ''
  $ready = Wait-Until -Seconds 600 -EveryMs 2000 {
    $script:status = Ask 'window.eq.getUpdateStatus().then((s) => JSON.stringify(s))'
    $now = $script:status | ConvertFrom-Json
    if ($now.state -eq 'error') { return $true }
    $now.state -eq 'ready' -and $now.version -eq $version
  }
  $ok = $ready -and ($script:status | ConvertFrom-Json).state -eq 'ready'
  Check "its updater downloads $version" $ok $script:status
  if (-not $ok) { return }
  if ($Restart) { $null = Ask 'void setTimeout(() => window.eq.installUpdate(), 200)' }
  else { $null = Ask 'void setTimeout(() => window.eq.closeWindow(), 200)' }
  $installed = Wait-Until -Seconds 180 {
    (Get-InstalledVersion) -eq $version -and (Get-UninstallEntries).Count -eq 1 -and
    (Get-UninstallEntries)[0].DisplayVersion -eq $version -and
    @(Get-Process -Name 'everquest-companion-ce-Setup-*' -ErrorAction SilentlyContinue).Count -eq 0
  }
  Check 'the update installs by itself' $installed (Get-InstalledVersion)
  if (-not $installed) { return }
  if ($Restart) {
    Check 'the app opens again by itself' (Wait-Until -Seconds 60 { (Get-AppProcesses).Count -gt 0 })
    # It opened without the debugging port: let it finish starting, end it, and start it again to look inside.
    Start-Sleep -Seconds 15
    Stop-AppHard
  }
  Test-Installed $version
  Check 'the new version reads the ordinary feed again' ([IO.File]::ReadAllText($FeedFile) -match '(?m)^url: \S+/releases/latest/download/\s*$')
  Test-Running $version
  Test-SettingsKept
  Check 'it closes' (Close-App)
}

function Invoke-Phase([string]$Name, [scriptblock]$Body) {
  Log ''
  Log "--- $Name"
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $before = $script:failed
  try { & $Body } catch { Check 'the phase ran to its end' $false $_.Exception.Message }
  if ($script:failed -gt $before) {
    $errors = Join-Path $UserData 'errors.log'
    if (Test-Path $errors) {
      Log "      the app's errors.log, last lines:"
      Get-Content -LiteralPath $errors -Tail 40 | ForEach-Object { Log "      $_" }
    }
  }
  Log "      $([int]$watch.Elapsed.TotalSeconds) s"
}

try {
  $versions = Get-Content -Raw -LiteralPath (Join-Path $Dir 'versions.json') | ConvertFrom-Json
  $version = [string]$versions.version
  $previous = [string]$versions.previous
  if (-not $FeedUrl) { $FeedUrl = "https://github.com/kaltinril/everquest-companion/releases/download/community-$version/" }
  Log "=== installer test: $version, updating from '$previous' ==="
  Log "$([Environment]::OSVersion.VersionString), PowerShell $($PSVersionTable.PSVersion)"

  New-Item -ItemType Directory -Force -Path $GameLogs | Out-Null
  Copy-Item -LiteralPath $GameLog -Destination (Join-Path $GameLogs 'eqlog_Primitive_freeport.txt')

  Invoke-Phase "1. fresh install of $version" { Test-FreshInstall }
  if ($previous) {
    Invoke-Phase "2. $version installed by hand over $previous" { Test-InstallOver }
    Invoke-Phase "3. $previous updates itself, restart to update" { Test-Updater -Restart }
    Invoke-Phase "4. $previous updates itself, applied on close" { Test-Updater }
  }
  else { Log 'SKIP  phases 2 to 4 (no previous release given): the update path is NOT tested' }
}
catch { Check 'the test ran to its end' $false $_.Exception.Message }
finally {
  # A test that dies without a verdict looks like a hung VM from outside, so always leave one.
  Log ''
  if ($script:failed -eq 0) { Log 'RESULT: PASS' } else { Log "RESULT: FAIL ($($script:failed) failed)" }
  if ($ResultFile) { Set-Content -LiteralPath $ResultFile -Encoding ASCII -Value $lines }
}
if ($script:failed -eq 0) { exit 0 }
exit 1
