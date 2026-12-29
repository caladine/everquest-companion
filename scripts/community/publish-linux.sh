#!/usr/bin/env bash
# Add the Linux beta's files to a community release whose Windows side is finished (the last job of
# .github/workflows/community-linux.yml; RELEASING.md, "The Linux beta").
#
#   scripts/community/publish-linux.sh --tag community-<version> --dir <folder> [--publish]
#
# <folder> holds the AppImage and test-linux.yml, at any depth. Without --publish it only checks.
# It stops, changing nothing, unless:
#   - the release exists, is not a draft, and already has its Windows installer and test.yml;
#   - its Windows workflow run ended in success (so verify-release.sh has seen exactly its five files);
#   - no Linux file is on it yet: a file on a release is never replaced, the next version fixes it;
#   - test-linux.yml names this version and AppImage, with its real sha512 and size.
# Then it uploads the two files and SHA256SUMS-linux.txt, adds a "Linux (beta)" section to the end of the
# notes, and downloads the files again to compare. It never touches a Windows file or what is Latest, and
# checks at the end that this release did not become Latest (an older one may be getting its files late).
set -euo pipefail

repo_slug=kaltinril/everquest-companion
tag=
dir=
publish=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag=$2; shift ;;
    --dir) dir=$2; shift ;;
    --publish) publish=1 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done
fail() { echo "STOP: $*" >&2; exit 1; }

[[ "$tag" =~ ^community-[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "--tag must be community-x.y.z, got '$tag'"
[ -d "$dir" ] || fail "--dir '$dir' is not a folder"
version=${tag#community-}
# No version in the name: electron-builder.yml `appImage.artifactName` says why.
image="everquest-companion-ce-x86_64.AppImage"
sums=SHA256SUMS-linux.txt

# 1. The files.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/up" "$work/down"
for name in "$image" test-linux.yml; do
  found=$(find "$dir" -type f -name "$name")
  [ -n "$found" ] && [ "$(printf '%s\n' "$found" | wc -l)" -eq 1 ] || fail "expected one $name under $dir"
  cp "$found" "$work/up/$name"
done
yml=$(tr -d '\r' <"$work/up/test-linux.yml")
field() { printf '%s\n' "$yml" | sed -n "s/^$1 *//p" | tr -d "'\""; }
sha512=$(openssl dgst -sha512 -binary "$work/up/$image" | base64 -w0)
size=$(wc -c <"$work/up/$image" | tr -d ' ')
[ "$(field 'version:')" = "$version" ] || fail "test-linux.yml version is '$(field 'version:')', expected $version"
[ "$(field 'path:')" = "$image" ] || fail "test-linux.yml path is '$(field 'path:')', expected $image"
[ "$(field '  - url:')" = "$image" ] || fail "test-linux.yml should list $image alone"
[ "$(field 'sha512:')" = "$sha512" ] || fail "test-linux.yml sha512 does not match $image"
[ "$(field '    sha512:')" = "$sha512" ] || fail "test-linux.yml files[0].sha512 does not match $image"
[ "$(field '    size:')" = "$size" ] || fail "test-linux.yml size is '$(field '    size:')', $image is $size bytes"
(cd "$work/up" && sha256sum "$image" >"$sums")
echo "ok: $image ($size bytes) and its update file agree"

# 2. The release: Windows finished, no Linux file yet.
[ "$(gh release view "$tag" --repo "$repo_slug" --json isDraft --jq .isDraft | tr -d '\r')" = false ] || fail "$tag is not a published release"
assets=$(gh release view "$tag" --repo "$repo_slug" --json assets --jq '.assets[].name' | tr -d '\r')
for name in "everquest-companion-ce-Setup-$version.exe" test.yml; do
  grep -qxF "$name" <<<"$assets" || fail "$tag has no $name: the Windows release comes first"
done
for name in "$image" test-linux.yml "$sums"; do
  if grep -qxF "$name" <<<"$assets"; then fail "$tag already has $name; a published file is never replaced"; fi
done
run=$(gh run list --repo "$repo_slug" --workflow community-release.yml --branch "$tag" --limit 1 --json status,conclusion --jq '.[] | "\(.status)/\(.conclusion)"' | tr -d '\r')
[ "$run" = completed/success ] || fail "the Windows release run for $tag is '${run:-not found}', expected completed/success"
echo "ok: $tag is published, its Windows run is green, and it has no Linux files yet"

# 3. The notes: what is there, then the Linux section, once.
gh release view "$tag" --repo "$repo_slug" --json body --jq .body | tr -d '\r' >"$work/notes.md"
if ! grep -q '^## Linux (beta)$' "$work/notes.md"; then
  cat >>"$work/notes.md" <<EOF

## Linux (beta)

New and little tested: please tell us how it goes. Download \`$image\`, make it executable (\`chmod +x\`) and open it. It finds a game installed with Wine, Proton (Steam), Lutris, Bottles or Heroic. [Installing on Linux](https://github.com/$repo_slug/blob/main_community/docs/INSTALL-LINUX.md) has the steps, what does not work yet, and how to report a problem. \`$sums\` holds its checksum.
EOF
fi

if [ $publish -eq 0 ]; then
  echo "dry run: nothing changed on $tag."
  exit 0
fi

latest_tag() { gh api "repos/$repo_slug/releases/latest" --jq .tag_name | tr -d '\r'; }
latest_before=$(latest_tag)

# 4. The app first, its update file last: an update file never names a file that is not there.
gh release upload "$tag" --repo "$repo_slug" "$work/up/$image" "$work/up/$sums"
gh release upload "$tag" --repo "$repo_slug" "$work/up/test-linux.yml"
gh release edit "$tag" --repo "$repo_slug" --notes-file "$work/notes.md"

# 5. As GitHub serves them.
gh release download "$tag" --repo "$repo_slug" --dir "$work/down" --pattern "$image" --pattern test-linux.yml --pattern "$sums"
for name in "$image" test-linux.yml "$sums"; do
  cmp "$work/up/$name" "$work/down/$name" || fail "$name on the release differs from the one built"
done
if [ "$latest_before" != "$tag" ] && [ "$(latest_tag)" = "$tag" ]; then
  fail "$tag became Latest while its Linux files were added; Latest was $latest_before"
fi
echo
echo "Added the Linux beta to $tag: $image, test-linux.yml, $sums. Windows files and Latest are untouched."
