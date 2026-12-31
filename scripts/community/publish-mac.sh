#!/usr/bin/env bash
# Add one chip's Mac files to a community release whose Windows side is finished (the last job of
# .github/workflows/community-mac-chip.yml; RELEASING.md, "The experimental Mac build").
#
#   scripts/community/publish-mac.sh --tag community-<version> --chip arm64|x64 --dir <folder> [--publish]
#
# <folder> holds that chip's dmg and zip, at any depth. Without --publish it only checks.
# It stops, changing nothing, unless:
#   - the release exists, is not a draft, and already has its Windows installer and test.yml;
#   - its Windows workflow run ended in success (so verify-release.sh has seen exactly its five files).
# An app file already on the release is never replaced, so a repeated run adds only what is missing. The one file it
# replaces is SHA256SUMS-mac.txt, written each time from what GitHub says is on the release: right after one chip or
# two, in any order. It publishes no update file (the Mac app does not update itself), and leaves the notes, Latest and
# every Windows and Linux file alone.
set -euo pipefail

repo_slug=kaltinril/everquest-companion
tag=
dir=
chip=
publish=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag=${2:-}; shift ;;
    --dir) dir=${2:-}; shift ;;
    --chip) chip=${2:-}; shift ;;
    --publish) publish=1 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done
fail() { echo "STOP: $*" >&2; exit 1; }

[[ "$tag" =~ ^community-[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "--tag must be community-x.y.z, got '$tag'"
[[ "$chip" =~ ^(arm64|x64)$ ]] || fail "--chip must be arm64 or x64, got '$chip'"
[ -d "$dir" ] || fail "--dir '$dir' is not a folder"
version=${tag#community-}
app="everquest-companion-ce-$version-mac" # electron-builder.yml `mac.artifactName`
sums=SHA256SUMS-mac.txt
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/up"

# 1. The files.
for name in "$app-$chip.dmg" "$app-$chip.zip"; do
  found=$(find "$dir" -type f -name "$name")
  [ -n "$found" ] && [ "$(printf '%s\n' "$found" | wc -l)" -eq 1 ] || fail "expected one $name under $dir"
  [ -s "$found" ] || fail "$name is empty"
  cp "$found" "$work/up/$name"
done
echo "ok: the dmg and zip for $chip"

# 2. The release: Windows finished. One line per file: name, state, sha256.
list_assets() {
  gh api "repos/$repo_slug/releases/tags/$tag" --jq '.assets[] | "\(.name) \(.state) \(.digest)"' | tr -d '\r' >"$work/assets"
}
uploaded() { grep -q "^${1//./\\.} uploaded " "$work/assets"; }
digest() { sed -n "s/^${1//./\\.} uploaded sha256:\([0-9a-f]\{64\}\)$/\1/p" "$work/assets"; }
[ "$(gh release view "$tag" --repo "$repo_slug" --json isDraft --jq .isDraft | tr -d '\r')" = false ] || fail "$tag is not a published release"
list_assets || fail "the files of $tag could not be read"
for name in "everquest-companion-ce-Setup-$version.exe" test.yml; do
  uploaded "$name" || fail "$tag has no $name: the Windows release comes first"
done
run=$(gh run list --repo "$repo_slug" --workflow community-release.yml --branch "$tag" --limit 1 --json status,conclusion --jq '.[] | "\(.status)/\(.conclusion)"' | tr -d '\r')
[ "$run" = completed/success ] || fail "the Windows release run for $tag is '${run:-not found}', expected completed/success"
echo "ok: $tag is published and its Windows run is green"

if [ $publish -eq 0 ]; then
  echo "dry run: nothing changed on $tag."
  exit 0
fi

# 3. The app files that are not there yet. `--clobber` only for one whose upload broke off (GitHub keeps its name, no bytes).
for name in "$app-$chip.dmg" "$app-$chip.zip"; do
  if uploaded "$name"; then
    echo "kept: $name is already on $tag"
    continue
  fi
  again=()
  if grep -q "^${name//./\\.} " "$work/assets"; then again=(--clobber); fi
  gh release upload "$tag" --repo "$repo_slug" "$work/up/$name" ${again[@]+"${again[@]}"}
  list_assets || fail "the files of $tag could not be read"
  want=$(sha256sum "$work/up/$name" | cut -d' ' -f1)
  [ "$(digest "$name")" = "$want" ] || fail "$name on the release differs from the one built"
  echo "added: $name"
done

# 4. The checksum file, from every Mac file on the release now. Checked again after the upload: another run may have
#    added a file, or its own checksum file, in between.
write_sums() {
  local name
  : >"$work/up/$sums"
  for name in "$app-arm64.dmg" "$app-arm64.zip" "$app-x64.dmg" "$app-x64.zip"; do
    uploaded "$name" || continue
    [ -n "$(digest "$name")" ] || return 1
    echo "$(digest "$name")  $name" >>"$work/up/$sums"
  done
}
for try in 1 2 3 4 5; do
  if list_assets && write_sums; then
    if [ "$(digest "$sums")" = "$(sha256sum "$work/up/$sums" | cut -d' ' -f1)" ]; then
      echo
      echo "$tag has these Mac files, and $sums names them:"
      cat "$work/up/$sums"
      exit 0
    fi
    gh release upload "$tag" --repo "$repo_slug" "$work/up/$sums" --clobber || echo "try $try: $sums was not uploaded" >&2
  fi
  sleep "${PUBLISH_MAC_WAIT:-5}"
done
list_assets && write_sums && [ "$(digest "$sums")" = "$(sha256sum "$work/up/$sums" | cut -d' ' -f1)" ] || fail "$sums on $tag does not match its Mac files; run this chip again"
echo "$tag: $sums names every Mac file on it."
