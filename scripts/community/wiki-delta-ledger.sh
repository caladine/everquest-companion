# wiki-delta-ledger.sh: keeps a wiki-delta run's request ledger lines when the run does not land. Sourced by
# wiki-delta.sh, which sets repo, wt, branch and ledger first.
#
# Why (2026-12-22): a refresh failed at validate-data and was thrown away with its work tree, and 208 requests'
# lines went with it. The wiki was asked, so the lines are owed to the ledger whatever became of the data.
#
# How: on every way out (an EXIT trap) and before the work tree goes, the lines of the tree's ledger that
# main_community's does not hold are written to ONE SIDE FILE per run, .claude/worktrees/.wiki-ledger/<branch>.jsonl.
# A side file, not the main clone's ledger: a kept branch is often merged by hand later, and git refuses that
# merge while the main clone's ledger is changed. A run that merged leaves no side file. The next run carries every
# side file into its own branch, exact lines main_community already holds left out, so a branch merged in the
# meantime gives no duplicate. A side file whose work tree still stands is left to it.

ledger_side="$repo/.claude/worktrees/.wiki-ledger"

# The lines of <candidates> that <known> lacks, each once. Line ends are folded: a Windows checkout has CRLF.
ledger_new() { # <known> <candidates>
  awk 'FILENAME == ARGV[1] { sub(/\r$/, ""); seen[$0] = 1; next } { sub(/\r$/, "") } $0 != "" && !seen[$0]++' "$1" "$2"
}

# The side file as it should be now: everything this run holds that main_community does not. Safe to call twice.
# 1 when the lines could not be written.
save_ledger() {
  local side="$ledger_side/$branch.jsonl" tmp n
  mkdir -p "$ledger_side" && tmp=$(mktemp -d) || { echo "ledger: could not save this run's lines from $wt/$ledger" >&2; return 1; }
  git -C "$repo" show "main_community:$ledger" > "$tmp/known" 2>/dev/null
  cat "$side" "$wt/$ledger" > "$tmp/held" 2>/dev/null
  ledger_new "$tmp/known" "$tmp/held" > "$tmp/new"
  if [ -s "$tmp/new" ]; then
    if cp "$tmp/new" "$side.part" && mv -f "$side.part" "$side"; then
      n=$(wc -l < "$side")
      echo "ledger: $((n)) line(s) not in main_community yet, kept in $side (the next run carries them)"
    else
      echo "ledger: could not write $side; this run's lines are in $wt/$ledger" >&2
      rm -rf "$tmp"
      return 1
    fi
  else
    rm -f "$side"
  fi
  rm -rf "$tmp"
}

# Into the new work tree's ledger: the dry run's lines (<file>) and what earlier runs left in side files.
carry_ledger() { # <file with the dry run's lines>
  local f name taken=() tmp
  tmp=$(mktemp -d) || return 1
  cat "$1" > "$tmp/in"
  for f in "$ledger_side"/*.jsonl; do
    [ -f "$f" ] || continue
    name=$(basename "$f" .jsonl)
    if [ "$name" != "$branch" ] && [ -e "$repo/.claude/worktrees/$name/.git" ]; then
      echo "ledger: $f is left to its work tree, which still stands"
      continue
    fi
    cat "$f" >> "$tmp/in"
    taken+=("$f")
  done
  ledger_new "$wt/$ledger" "$tmp/in" > "$tmp/new"
  cat "$tmp/new" >> "$wt/$ledger" || { rm -rf "$tmp"; return 1; }
  rm -rf "$tmp"
  # This run's own side file holds them all before an older one goes.
  save_ledger || { echo "ledger: the older side files stay for the next run" >&2; return 0; }
  for f in ${taken[@]+"${taken[@]}"}; do
    [ "$f" = "$ledger_side/$branch.jsonl" ] || rm -f "$f"
  done
}
