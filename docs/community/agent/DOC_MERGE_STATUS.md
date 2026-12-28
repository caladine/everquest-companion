# Requirement rows that say "not merged"

A row in `docs/community/requirements/*.md` is written when a branch is built ("built on `x`, not merged, not seen on screen"). The merge then
lands and nobody edits the row. `scripts/community/doc-merge-status.mts` finds and fixes such rows. Run it before a release and after any
batch of merges.

## Run it

- Report only: `node --import tsx scripts/community/doc-merge-status.mts` (Node 24; about a minute).
- Rewrite: add `--write`, then read `git diff` (every changed line) and commit the docs alone.
- Options: `--dir <folder of .md files>` (default `docs/community/requirements`), `--base <trunk>` (default `main_community`). Run it from the work
  worktree so the diff lands on the work branch.

## What it prints

- A row whose one named branch is merged is rewritten to `merged <date> in <hash>`, or `merged <date> by fast-forward to <hash>`. The rest of the
  clause stays: "not seen on screen" stays, because a merge says nothing about the owner having seen it.
- "For a person": a line that names no branch, two branches, or a branch with two merge commits. Never touched.
- "Really not merged": no merge and no fast-forward found. Left as it is.

## Traps

- The reflog is local: a fast-forward from a clone whose reflog expired reads as "really not merged". Check with `git branch --contains` before
  believing it.
- A branch merged under another name or inside another merge has no `Merge branch 'x'` subject and is listed as really not merged. Fix it by hand
  with the commit that carried it.
- A row that says "not merged" because later commits on the same branch are still unmerged is rewritten too. The date and hash say which merge
  it means.
- "off `x`" in a row is the base, never the branch.
