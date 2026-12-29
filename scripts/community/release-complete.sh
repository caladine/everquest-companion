#!/usr/bin/env bash
# Is a community release COMPLETE: marked Latest, with the files of every platform we ship, and an
# update feed each platform's installs can read? The community-release skill's last step (section 6),
# before the release is called done or an issue is closed. Read-only: it changes nothing on GitHub.
#
#   bash scripts/community/release-complete.sh --tag community-<version>            # after promoting
#   bash scripts/community/release-complete.sh --tag community-<version> --staged   # before promoting
#
# It prints one MISSING line per fault, all of them, and exits 1 on any (2: bad usage, or GitHub could not
# be read). It checks that:
#   - the release is published and not a prerelease, and GitHub marks it Latest (--staged: not asked);
#   - every file of every platform in the table below is on it, fully uploaded;
#   - each platform's checksum file names its app file with the SHA-256 GitHub computed for it;
#   - each update feed names this version, the app file and its size, read from the URL the app itself
#     asks (electron-builder.yml `publish.url`, releases/latest/download/). While the release is not
#     Latest that URL serves another one, so the feed is then read from the release's own page.
#
# The other checks: verify-release.sh is the Windows workflow's last job, for a release that has only its
# five Windows files and is not Latest yet (it downloads them and checks the sha512); publish-linux.sh
# does the same for the Linux files as it adds them. This one downloads no app file.
#
# The experimental Mac files are reported in "info:" lines only: they come from a run of their own that nothing
# waits for, so missing ones are no fault and never change the last line or the exit code.
set -euo pipefail

# THE PLATFORMS A RELEASE MUST HAVE, and the only list of them: name | app file | update feed | checksum file | other
# files (space separated). Mac is not one while it is experimental (section 3 below). @V@ is the version. Feed names are
# electron-updater's: the pinned channel `test` (electron-builder.yml), with -linux after it on Linux.
platforms='
Windows|everquest-companion-ce-Setup-@V@.exe|test.yml|SHA256SUMS.txt|everquest-companion-ce-Setup-@V@.exe.blockmap
Linux|everquest-companion-ce-x86_64.AppImage|test-linux.yml|SHA256SUMS-linux.txt|
'

repo_slug=kaltinril/everquest-companion
tag=
staged=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag=${2:-}; shift ;;
    --staged) staged=1 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done
stop() { echo "STOP: $*" >&2; exit 2; }
[[ "$tag" =~ ^community-[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "--tag must be community-x.y.z, got '$tag'"
version=${tag#community-}
config="$(cd "$(dirname "$0")/../.." && pwd)/electron-builder.yml"
feed_base=$(tr -d '\r' <"$config" | sed -n 's|^ *url: *\(https://[^ ]*/releases/latest/download/\) *$|\1|p')
[ -n "$feed_base" ] || stop "no releases/latest/download/ feed URL in $config"

faults=0
missing() { echo "MISSING: $*"; faults=$((faults + 1)); }

# 1. The release and Latest.
state=$(gh api "repos/$repo_slug/releases/tags/$tag" --jq '"\(.draft) \(.prerelease)"' | tr -d '\r') || stop "no published release $tag could be read"
[ "$state" = "false false" ] || missing "$tag is draft/prerelease '$state'"
latest=$(gh api "repos/$repo_slug/releases/latest" --jq .tag_name | tr -d '\r') || stop "GitHub's Latest could not be read"
if [ "$latest" = "$tag" ]; then
  echo "ok: $tag is marked Latest"
else
  feed_base="https://github.com/$repo_slug/releases/download/$tag/"
  if [ $staged = 1 ]; then echo "staged: Latest is $latest"; else missing "$tag is not marked Latest; Latest is $latest"; fi
fi

# 2. Every platform.
assets=$(gh api "repos/$repo_slug/releases/tags/$tag" --jq '.assets[] | "\(.name) \(.state) \(.size) \(.digest)"' | tr -d '\r') || stop "the files of $tag could not be read"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
has() { grep -q "^${1//./\\.} uploaded " <<<"$assets"; }
fetch() { curl -fsSL --retry 3 --max-time 60 "$1" | tr -d '\r' >"$work/file"; }
field() { sed -n "s/^$1 *//p" "$work/file" | tr -d "'\""; }

while IFS='|' read -r platform app feed sums other; do
  [ -n "$platform" ] || continue
  before=$faults
  for name in $app $feed $sums $other; do has "$name" || missing "$platform: $name is not on $tag"; done
  if has "$app"; then
    read -r _ _ size digest <<<"$(grep "^${app//./\\.} " <<<"$assets")"
    if has "$sums"; then
      if ! fetch "https://github.com/$repo_slug/releases/download/$tag/$sums"; then
        missing "$platform: $sums could not be downloaded"
      elif ! grep -qE "^${digest#sha256:} [ *]${app//./\\.}$" "$work/file"; then
        missing "$platform: $sums does not match $app"
      fi
    fi
  else
    size=none
  fi
  # Read even when the file is missing: what the app's own update check gets is the point.
  if ! fetch "$feed_base$feed"; then
    missing "$platform: the update feed cannot be read: $feed_base$feed"
  else
    [ "$(field 'version:')" = "$version" ] || missing "$platform: $feed_base$feed names version '$(field 'version:')', not $version"
    [ "$(field 'path:')" = "$app" ] || missing "$platform: $feed names '$(field 'path:')', not $app"
    [ "$(field '    size:')" = "$size" ] || missing "$platform: $feed gives '$(field '    size:')' bytes, $app on the release: $size"
  fi
  [ "$faults" -ne "$before" ] || echo "ok: $platform: $app, its checksum, and $feed_base$feed"
done <<<"${platforms//@V@/$version}"

# 3. The experimental Mac files, for information. Nothing here may count as a fault or stop the script.
mac_sums=SHA256SUMS-mac.txt
fetch "https://github.com/$repo_slug/releases/download/$tag/$mac_sums" 2>/dev/null || : >"$work/file"
for chip in 'Apple Silicon|arm64' 'Intel|x64'; do
  for ext in dmg zip; do
    name="everquest-companion-ce-$version-mac-${chip#*|}.$ext"
    line=$(grep "^${name//./\\.} uploaded " <<<"$assets" || true)
    if [ -z "$line" ]; then
      echo "info: Mac (${chip%|*}): $name is not on $tag"
    elif grep -qxF "${line##* sha256:}  $name" "$work/file"; then
      echo "info: Mac (${chip%|*}): $name and its checksum"
    else
      echo "info: Mac (${chip%|*}): $name is on $tag, but $mac_sums does not match it"
    fi
  done
done

echo
if [ "$faults" -ne 0 ]; then
  echo "NOT COMPLETE: $tag, $faults fault(s) above (the community-release skill, sections 3 to 5)." >&2
  exit 1
fi
if [ "$latest" = "$tag" ]; then
  echo "COMPLETE: $tag is Latest, with every platform's files and update feed."
else
  echo "READY TO PROMOTE: $tag has every platform's files and update feed; Latest is still $latest."
fi
