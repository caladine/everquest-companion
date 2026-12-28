# fetch-release.ps1 - download a published release's installer, and the one players update from,
# and check both against their SHA256SUMS.txt. Installs and starts nothing.
#
#   powershell -ExecutionPolicy Bypass -File scripts\sandbox\fetch-release.ps1 -Tag community-<v> -Dir <folder>
#
# -From names another release to update from. Needs gh and a token that can read the repo (GH_TOKEN,
# or the gh login). Leaves the two installers and versions.json ({ version, previous }) in -Dir.
# ASCII only, Windows PowerShell 5.1 (installer-lib.ps1).

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Tag,
  [Parameter(Mandatory = $true)][string]$Dir,
  [string]$From = '',
  [string]$Repo = 'kaltinril/everquest-companion'
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'installer-lib.ps1')

function Get-Installer([string]$OfTag) {
  $version = Get-TagVersion $OfTag
  $name = Get-InstallerName $version
  $sums = Join-Path $Dir "SHA256SUMS-$version.txt"
  gh release download $OfTag --repo $Repo --dir $Dir --pattern $name --clobber
  if ($LASTEXITCODE -ne 0) { throw "could not download $name from $OfTag" }
  gh release download $OfTag --repo $Repo --output $sums --pattern SHA256SUMS.txt --clobber
  if ($LASTEXITCODE -ne 0) { throw "could not download SHA256SUMS.txt from $OfTag" }
  $want = Get-ExpectedSha256 -SumsText (Get-Content -Raw $sums) -FileName $name
  $have = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Dir $name)).Hash.ToLowerInvariant()
  if ($have -cne $want) { throw "$name does not match its SHA256SUMS.txt: $have, expected $want" }
  Write-Host "PASS  $name matches SHA256SUMS.txt ($have)"
  return $version
}

$null = Get-TagVersion $Tag # its shape, before anything uses it
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
if ($From) {
  if ([version](Get-TagVersion $From) -ge [version](Get-TagVersion $Tag)) { throw "-From $From is not older than $Tag" }
}
else {
  $json = gh release list --repo $Repo --limit 50 --exclude-drafts --exclude-pre-releases --json tagName,isLatest
  if ($LASTEXITCODE -ne 0) { throw 'could not list the releases' }
  $list = @(($json -join "`n") | ConvertFrom-Json | ForEach-Object { $_ })
  $latest = [string]($list | Where-Object { $_.isLatest } | ForEach-Object { $_.tagName } | Select-Object -First 1)
  $From = Get-PreviousTag -Tag $Tag -Tags @($list | ForEach-Object { $_.tagName }) -Latest $latest
}
Write-Host "testing $Tag; updating from $From"
$version = Get-Installer $Tag
$previous = Get-Installer $From
@{ version = $version; previous = $previous } | ConvertTo-Json | Set-Content -Encoding ASCII -Path (Join-Path $Dir 'versions.json')
