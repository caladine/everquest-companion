#!/usr/bin/env bash
# wiki-cache.sh: the gitignored wiki page caches, kept on GitHub so any PC can run a delta.
#
#   bash scripts/community/wiki-cache.sh pull     # restore the caches from the wiki-cache release (only if missing)
#   bash scripts/community/wiki-cache.sh pull --force   # restore even over existing caches
#   bash scripts/community/wiki-cache.sh push     # upload the main clone's caches to the wiki-cache release
#   bash scripts/community/wiki-cache.sh sync     # restore them when missing, or when another PC pushed since (every delta does)
#   bash scripts/community/wiki-cache.sh status   # what the release holds and what this clone has
#
# WHY (2026-12-20): `scripts/sources/cache/{items,mobs,rendered,eoz}` are gitignored (tens of MB of
# page text that every delta rewrites), so they lived only on the PC that ran the last delta. On a
# new PC the delta refused ("the item and mob caches are missing") and the only way back was a full
# scrape of items and mobs. Now `wiki-delta.sh` pushes them after every delta and pulls them when
# they are missing.
#
# SYNC (2026-12-30): a PC that comes back after deltas ran elsewhere still has its old caches. A delta
# there would have worked from them and then pushed them over the good copy. So each pull and push
# notes which upload this clone holds (`wiki-cache-stamp` in the git folder), and `sync` pulls when
# the release holds another one. A delta whose push failed keeps its caches: the release did not move.
#
# WHERE: one asset, `wiki-cache.tar.gz`, on the release tagged `wiki-cache`, a PRE-RELEASE created
# with `--latest=false` like the voice packs (voice-pack.mts): the updater reads only the release
# marked Latest, so this release never reaches an install. Each push replaces the asset (--clobber).
# The page text is eqlwiki's, CC BY-SA 4.0 and, for edits since 2026-12-24, CC BY-NC-SA 4.0; the release notes credit it.
#
# Run from the main clone (a worktree's caches are junctions to the main clone's). Needs `gh` logged in.

set -u
repo_slug=kaltinril/everquest-companion
tag=wiki-cache
asset=wiki-cache.tar.gz
dirs="items mobs rendered eoz"

die() { echo "wiki-cache: $*" >&2; exit 1; }
root=$(git rev-parse --show-toplevel) || die "not in a git checkout"
cache="$root/scripts/sources/cache"
command -v gh >/dev/null || die "gh is not installed"
gh auth status >/dev/null 2>&1 || die "gh is not logged in (gh auth login)"

stamp="$(git rev-parse --path-format=absolute --git-common-dir)/wiki-cache-stamp"
# When the release's asset was last uploaded: what tells one push from the next.
uploaded_at() { gh release view "$tag" --repo "$repo_slug" --json assets --jq ".assets[] | select(.name==\"$asset\") | .updatedAt"; }
note_upload() { uploaded_at > "$stamp" || rm -f "$stamp"; }

have_caches() { [ -n "$(ls -A "$cache/items" 2>/dev/null)" ] && [ -n "$(ls -A "$cache/mobs" 2>/dev/null)" ]; }

cmd=${1:-}; force=0; [ "${2:-}" = "--force" ] && force=1
if [ "$cmd" = sync ]; then
  at=$(uploaded_at) && [ -n "$at" ] || die "could not read the $tag release, caches left as they are"
  if have_caches && [ "$(cat "$stamp" 2>/dev/null)" = "$at" ]; then echo "wiki-cache: the caches here are the release's newest ($at)"; exit 0; fi
  cmd=pull; force=1
fi
case "$cmd" in
  pull)
    if have_caches && [ "$force" = 0 ]; then echo "wiki-cache: caches already here, nothing pulled (--force to replace)"; exit 0; fi
    gh release view "$tag" --repo "$repo_slug" >/dev/null 2>&1 || die "no $tag release on $repo_slug yet (run push from a PC that has the caches)"
    tmp=$(mktemp -d)
    gh release download "$tag" --repo "$repo_slug" --pattern "$asset" --dir "$tmp" || die "download failed"
    for d in $dirs; do rm -rf "${cache:?}/$d"; done
    tar -xzf "$tmp/$asset" -C "$cache" || die "extract failed"
    rm -rf "$tmp"
    note_upload
    have_caches || die "the archive did not hold the item and mob caches"
    echo "wiki-cache: restored $dirs from the $tag release"
    ;;
  push)
    have_caches || die "this clone has no item and mob caches to push"
    tmp=$(mktemp -d)
    present=""; for d in $dirs; do [ -d "$cache/$d" ] && present="$present $d"; done
    tar -czf "$tmp/$asset" -C "$cache" $present || die "archive failed"
    size=$(du -h "$tmp/$asset" | cut -f1)
    if ! gh release view "$tag" --repo "$repo_slug" >/dev/null 2>&1; then
      notes="The wiki page caches the data scripts need to run a delta (scripts/community/wiki-cache.sh). Not an app build: nothing to install.

Page text from eqlwiki.com (EverQuest Legends wiki), by its editors: CC BY-SA 4.0, edits since Dec 24, 2026 CC BY-NC-SA 4.0 (noncommercial)."
      gh release create "$tag" --repo "$repo_slug" --prerelease --latest=false \
        --title "Wiki page caches (for the data scripts, not an app build)" --notes "$notes" \
        "$tmp/$asset" || die "release create failed"
    else
      gh release upload "$tag" --repo "$repo_slug" --clobber "$tmp/$asset" || die "upload failed"
    fi
    rm -rf "$tmp"
    note_upload
    echo "wiki-cache: pushed$present ($size) to the $tag release"
    ;;
  status)
    if have_caches; then echo "this clone: caches present"; else echo "this clone: item and mob caches MISSING"; fi
    gh release view "$tag" --repo "$repo_slug" --json assets,isPrerelease \
      --jq '"release: prerelease=" + (.isPrerelease|tostring) + "; " + (.assets[] | .name + " " + ((.size/1048576*10|floor)/10|tostring) + " MB, updated " + .updatedAt)' 2>/dev/null \
      || echo "release: none yet"
    ;;
  *) sed -n '2,8p' "$0"; exit 2 ;;
esac
