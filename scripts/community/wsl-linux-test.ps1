# wsl-linux-test.ps1 - run scripts/community/wsl-linux-test.sh inside WSL (Ubuntu) from Windows.
# Examples:
#   .\scripts\community\wsl-linux-test.ps1 deps setup sync build   # first time (asks for your WSL password once)
#   .\scripts\community\wsl-linux-test.ps1 sync build unit         # test the Windows clone's current commit
#   .\scripts\community\wsl-linux-test.ps1 app                     # open the Linux app on your desktop (WSLg)
#   .\scripts\community\wsl-linux-test.ps1 shots                   # Linux comparison screenshots
param([Parameter(ValueFromRemainingArguments = $true)] [string[]] $Steps)
$ErrorActionPreference = 'Stop'
$distro = if ($env:EQC_WSL_DISTRO) { $env:EQC_WSL_DISTRO } else { 'Ubuntu' }
$tree = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
# The main clone holds every object (a worktree's .git file names a Windows path WSL cannot follow),
# and this tree's HEAD is the commit to test.
$common = (git -C $tree rev-parse --path-format=absolute --git-common-dir).Trim()
$main = Split-Path -Parent $common
$ref = (git -C $tree rev-parse HEAD).Trim()
function ConvertTo-WslPath([string] $p) { $p = $p -replace '\\', '/'; '/mnt/' + $p.Substring(0, 1).ToLower() + $p.Substring(2) }
$script = (ConvertTo-WslPath $tree) + '/scripts/community/wsl-linux-test.sh'
wsl -d $distro --cd ~ -- env "WIN_REPO=$(ConvertTo-WslPath $main)" "REF=$ref" bash $script @Steps
exit $LASTEXITCODE
