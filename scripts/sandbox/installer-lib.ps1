# installer-lib.ps1 - the parts of the installer test that touch nothing by themselves.
#
# DOT-SOURCE THIS, never run it: it defines functions and nothing else, so
# tests/installerTest.test.mts can call them on any PC.
#
# ASCII ONLY, and Windows PowerShell 5.1: that is what Windows Sandbox has, and it reads a
# BOM-less .ps1 as ANSI, where a stray non-ASCII character in a string is a parse error.

# THE GUARD. The test installs, starts, updates and removes the real app and deletes its settings
# folder, so it runs only on a machine that is thrown away afterwards: a GitHub-hosted runner, or
# Windows Sandbox (whose user is always WDAGUtilityAccount). There is no switch to get past it: on
# a player's or the owner's PC it would remove their install and their settings.
function Test-DisposableMachine {
  param([string]$UserName, [string]$GitHubActions, [string]$RunnerEnvironment)
  if ($UserName -eq 'WDAGUtilityAccount') { return $true }
  return ($GitHubActions -eq 'true' -and $RunnerEnvironment -eq 'github-hosted')
}

function Get-InstallerName([string]$Version) { return "everquest-companion-ce-Setup-$Version.exe" }

function Get-TagVersion([string]$Tag) {
  if ($Tag -cnotmatch '^community-(\d+\.\d+\.\d+)$') { throw "tag must be community-x.y.z, got '$Tag'" }
  return $Matches[1]
}

# The release players are updating FROM: the one marked Latest when it is older than the tested
# one, else the newest older one (the tested release is Latest already, or an old one is tested).
function Get-PreviousTag {
  param([string]$Tag, [string[]]$Tags, [string]$Latest)
  $mine = [version](Get-TagVersion $Tag)
  $older = @($Tags | Where-Object { $_ -cmatch '^community-\d+\.\d+\.\d+$' -and [version](Get-TagVersion $_) -lt $mine })
  if ($older.Count -eq 0) { throw "no community release older than $Tag" }
  if ($older -ccontains $Latest) { return $Latest }
  return ($older | Sort-Object { [version](Get-TagVersion $_) } -Descending | Select-Object -First 1)
}

# The checksum SHA256SUMS.txt gives for a file, or an error that says what the file holds.
function Get-ExpectedSha256 {
  param([string]$SumsText, [string]$FileName)
  foreach ($line in ($SumsText -split "\r?\n")) {
    if ($line -cmatch '^([0-9a-f]{64}) [ *](.+)$' -and $Matches[2] -ceq $FileName) { return $Matches[1] }
  }
  throw "SHA256SUMS.txt does not name ${FileName}: $SumsText"
}

# The app's update settings with another feed address. The real updater then takes a release that
# is not marked Latest. Every other line stays as the installer wrote it.
function Set-FeedUrl {
  param([string]$Yml, [string]$Url)
  $line = [regex]'(?m)^url: [^\r\n]*'
  if ($line.Matches($Yml).Count -ne 1) { throw "app-update.yml should have one url line: $Yml" }
  return $line.Replace($Yml, "url: $Url")
}

# "C:\path with spaces\Uninstall X.exe" /currentuser -> the exe and the rest.
function Split-CommandLine([string]$Line) {
  if ($Line -match '^"([^"]+)"\s*(.*)$') { return @{ Exe = $Matches[1]; Rest = $Matches[2] } }
  throw "not a quoted command line: '$Line'"
}

# ---- the app's own window, over Chromium's debugging port (no Node, no Playwright: a clean
# machine has neither) ----

function Get-DebugTargets([int]$Port) {
  $answer = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/json/list" -TimeoutSec 5
  # 5.1 hands a JSON array down the pipe as one object.
  return @($answer | ForEach-Object { $_ })
}

# Run a JavaScript expression in a page and return its value; a promise is waited for.
function Invoke-Page {
  param([string]$SocketUrl, [string]$Js, [int]$TimeoutSeconds = 60)
  $socket = New-Object System.Net.WebSockets.ClientWebSocket
  $timer = New-Object System.Threading.CancellationTokenSource
  $timer.CancelAfter($TimeoutSeconds * 1000)
  try {
    $null = $socket.ConnectAsync([Uri]$SocketUrl, $timer.Token).GetAwaiter().GetResult()
    $ask = @{ id = 1; method = 'Runtime.evaluate'; params = @{ expression = $Js; awaitPromise = $true; returnByValue = $true } }
    $bytes = [Text.Encoding]::UTF8.GetBytes(($ask | ConvertTo-Json -Depth 5 -Compress))
    $out = New-Object 'System.ArraySegment[byte]' -ArgumentList @(, $bytes)
    $null = $socket.SendAsync($out, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $timer.Token).GetAwaiter().GetResult()
    $buffer = New-Object byte[] 65536
    $in = New-Object 'System.ArraySegment[byte]' -ArgumentList @(, $buffer)
    while ($true) {
      $message = New-Object System.IO.MemoryStream
      do {
        $part = $socket.ReceiveAsync($in, $timer.Token).GetAwaiter().GetResult()
        if ($part.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) { throw 'the page closed the connection' }
        $message.Write($buffer, 0, $part.Count)
      } until ($part.EndOfMessage)
      $answer = [Text.Encoding]::UTF8.GetString($message.ToArray()) | ConvertFrom-Json
      if ($answer.id -ne 1) { continue } # an event, not our answer
      if ($answer.error) { throw "the page refused: $($answer.error.message)" }
      if ($answer.result.exceptionDetails) { throw "the page threw: $($answer.result.exceptionDetails.exception.description)" }
      return $answer.result.result.value
    }
  }
  finally {
    $timer.Dispose()
    $socket.Dispose()
  }
}

# Ask until it says yes or the time is up. A question that throws counts as a no.
function Wait-Until {
  param([scriptblock]$Ask, [int]$Seconds, [int]$EveryMs = 500)
  $watch = [Diagnostics.Stopwatch]::StartNew()
  while ($true) {
    try { if (& $Ask) { return $true } } catch { $null = $_ }
    if ($watch.Elapsed.TotalSeconds -ge $Seconds) { return $false }
    Start-Sleep -Milliseconds $EveryMs
  }
}
