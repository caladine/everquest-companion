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
# the release holds another one. The note is the upload time read BEFORE a download, and after a push the
# time of an asset whose digest is the archive we sent; when another PC pushed over ours there is no note,
# so the next sync pulls theirs.
#
# NEVER PUSHED: a delta leaves `wiki-cache-unpushed` in the git folder before it changes the caches, and a
# push or a pull removes it. While it is there and the release did not move, `sync` keeps the caches; when
# another PC pushed as well, `sync` stops, because either copy lacks pages the other has. Only a delta
# leaves the mark: caches changed by a full scrape or by hand are pushed by hand.
#
# A PULL REPLACES NOTHING UNTIL THE ARCHIVE IS PROVED: it is unpacked in a folder beside the caches, must hold
# items and mobs, and only then are the folders swapped by rename. Any failure or interrupt puts the old ones
# back. A cache folder the archive lacks is left as it is.
#
# WHERE: one asset, `wiki-cache.tar.gz`, on the release tagged `wiki-cache`, a PRE-RELEASE created
# with `--latest=false` like the voice packs (voice-pack.mts): the updater reads only the release
# marked Latest, so this release never reaches an install. Each push replaces the asset (--clobber).
# The page text is eqlwiki's, CC BY-SA 4.0 and, for edits since 2026-12-24, CC BY-NC-SA 4.0; the release notes credit it.
#
# Runs from the main clone only (`status` anywhere): a worktree's caches are junctions to the main clone's, which
# a pull must not replace and tar would pack as links. A cache folder that is a link is refused for the same reason.
# Needs `gh` logged in.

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

gitdir=$(git rev-parse --path-format=absolute --git-common-dir)
stamp="$gitdir/wiki-cache-stamp"
unpushed="$gitdir/wiki-cache-unpushed"   # left by wiki-delta.sh

# "<upload time> <sha256:digest>" of the release's asset: what tells one push from the next. Nothing when it has none.
asset_info() { gh api "repos/$repo_slug/releases/tags/$tag" --jq ".assets[] | select(.name==\"$asset\") | .updated_at + \" \" + (.digest // \"\")"; }
note_upload() { [ -n "$1" ] && echo "$1" > "$stamp" || rm -f "$stamp"; }

filled() { [ -n "$(ls -A "$1" 2>/dev/null)" ]; }
holds_caches() { filled "$1/items" && filled "$1/mobs"; }
have_caches() { holds_caches "$cache"; }

main_clone_only() {
  [ "$(git rev-parse --path-format=absolute --git-dir)" = "$gitdir" ] || die "run $cmd from the main clone, not a worktree"
  local d
  for d in $dirs; do [ ! -L "$cache/$d" ] || die "$cache/$d is a link, not a folder: $cmd leaves it alone"; done
}

# --- every way out: the old caches back if a swap was part way, then the temporary folder goes ---
work=""; swapping=0
put_back() { # what moved is read off the disk, so it is right wherever the swap stopped
  local d ok=0
  for d in $swap; do
    if [ ! -e "$work/new/$d" ] && [ -e "$cache/$d" ]; then mv "$cache/$d" "$work/new/$d" || { ok=1; continue; }; fi
    if [ -e "$work/old/$d" ]; then mv "$work/old/$d" "$cache/$d" || ok=1; fi
  done
  return "$ok"
}
leave() {
  trap '' INT TERM HUP
  if [ "$swapping" = 1 ]; then
    if put_back; then echo "wiki-cache: the old caches are back in place" >&2
    else echo "wiki-cache: could NOT put every old cache back; what is missing from $cache is in $work/old" >&2; return; fi
  fi
  [ -z "$work" ] || rm -rf "$work"
}
trap leave EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

cmd=${1:-}; force=0; [ "${2:-}" = "--force" ] && force=1
case "$cmd" in pull|push|sync) main_clone_only ;; esac
at=""
if [ "$cmd" = sync ]; then
  at=$(asset_info) && at=${at%% *} && [ -n "$at" ] || die "could not read an archive on the $tag release, caches left as they are (if the last upload failed part way, push again from the PC that has the caches)"
  held=$(cat "$stamp" 2>/dev/null)
  if have_caches; then
    if [ "$held" = "$at" ]; then
      echo "wiki-cache: the caches here are the release's newest ($at)$([ -e "$unpushed" ] && echo ", with a delta's changes that were never pushed")"
      exit 0
    fi
    [ ! -e "$unpushed" ] || die "the caches here hold a delta's changes that were never pushed, and the release has moved too (here: ${held:-unknown}, release: $at). Nothing replaced. Keep the release's: pull --force. Keep these: push"
    [ -n "$held" ] || echo "wiki-cache: no note of which upload these caches came from, so they are replaced by the release's ($at)"
  fi
  cmd=pull; force=1
fi
case "$cmd" in
  pull)
    if have_caches && [ "$force" = 0 ]; then echo "wiki-cache: caches already here, nothing pulled (--force to replace)"; exit 0; fi
    # Read before the download: a push that lands in between then reads as newer than these caches.
    if [ -z "$at" ]; then
      at=$(asset_info) && at=${at%% *} && [ -n "$at" ] || die "no archive on the $tag release of $repo_slug, or it could not be read (run push from a PC that has the caches)"
    fi
    # Beside the caches: a rename is only safe and instant on one drive.
    work=$(mktemp -d "$cache/.wiki-cache-pull.XXXXXX") && mkdir "$work/new" "$work/old" || die "no temporary folder in $cache"
    gh release download "$tag" --repo "$repo_slug" --pattern "$asset" --dir "$work" || die "download failed, caches left as they are"
    # Through stdin: tar reads the C: of a Windows path as a host name.
    tar -xzf - -C "$work/new" < "$work/$asset" || die "the archive does not unpack, caches left as they are"
    holds_caches "$work/new" || die "the archive does not hold the item and mob caches, caches left as they are"
    swap=""; for d in $dirs; do filled "$work/new/$d" && swap="$swap $d"; done
    swapping=1
    for d in $swap; do
      if [ -e "$cache/$d" ]; then mv "$cache/$d" "$work/old/$d" || die "could not move the old $d cache aside (a program has it open?)"; fi
      mv "$work/new/$d" "$cache/$d" || die "could not move the new $d cache in"
    done
    swapping=0
    note_upload "$at"
    rm -f "$unpushed"
    echo "wiki-cache: restored$swap from the $tag release ($at)"
    ;;
  push)
    have_caches || die "this clone has no item and mob caches to push"
    work=$(mktemp -d) || die "no temporary folder"
    present=""; for d in $dirs; do [ -d "$cache/$d" ] && present="$present $d"; done
    tar -czf - -C "$cache" $present > "$work/$asset" || die "archive failed"
    size=$(du -h "$work/$asset" | cut -f1)
    digest="sha256:$(sha256sum < "$work/$asset" | cut -d' ' -f1)"
    if ! gh release view "$tag" --repo "$repo_slug" >/dev/null 2>&1; then
      notes="The wiki page caches the data scripts need to run a delta (scripts/community/wiki-cache.sh). Not an app build: nothing to install.

Page text from eqlwiki.com (EverQuest Legends wiki), by its editors: CC BY-SA 4.0, edits since Dec 24, 2026 CC BY-NC-SA 4.0 (noncommercial)."
      gh release create "$tag" --repo "$repo_slug" --prerelease --latest=false \
        --title "Wiki page caches (for the data scripts, not an app build)" --notes "$notes" \
        "$work/$asset" || die "release create failed"
    else
      gh release upload "$tag" --repo "$repo_slug" --clobber "$work/$asset" || die "upload failed"
    fi
    rm -f "$unpushed"
    info=$(asset_info) || info=""
    if [ "${info#* }" = "$digest" ]; then note_upload "${info%% *}"
    else note_upload ""; echo "wiki-cache: the release does not show this upload as its newest (another PC pushed, or it could not be read): the next sync pulls" >&2; fi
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
