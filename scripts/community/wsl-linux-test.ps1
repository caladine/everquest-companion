# wsl-linux-test.ps1 - run scripts/community/wsl-linux-test.sh inside WSL (Ubuntu) from Windows.
# Examples:
#   .\scripts\community\wsl-linux-test.ps1 deps setup sync build   # first time (asks for your WSL password once)
#   .\scripts\community\wsl-linux-test.ps1 sync build unit         # test the Windows clone's current commit
#   .\scripts\community\wsl-linux-test.ps1 app                     # open the Linux app on your desktop (WSLg)
#   .\scripts\community\wsl-linux-test.ps1 shots                   # Linux comparison screenshots
param([Parameter(ValueFromRemainingArguments = $true)] [string[]] $Steps)
$ErrorActionPreference = 'Stop'
$distro = if ($env:EQC_WSL_DISTRO) { $env:EQC_WSL_DISTRO } else { 'Ubuntu' }
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
# C:\git\x -> /mnt/c/git/x
$drive = $repo.Substring(0, 1).ToLower()
$wslRepo = "/mnt/$drive" + ($repo.Substring(2) -replace '\\', '/')
$script = "$wslRepo/scripts/community/wsl-linux-test.sh"
wsl -d $distro --cd ~ -- env "WIN_REPO=$wslRepo" bash $script @Steps
exit $LASTEXITCODE
