# Branches: the known reds, and the retired branches' pull requests

**Every branch in this file is retired as of 2026-10-26** (owner: "lets keep the old branches, merge
everything into main_community ... make sure main community is the new primary branch"). Each one was merged
into `main_community`, then given a `RETIRED.md` note. They are kept, locally and on `origin`, for their
history: never deleted, committed to or merged again (RULES.md rule 9). Work goes on a short-lived branch off
`main_community` (rules 1 and 3).

To find where a feature's code came from, `git log --merges --grep="Merge branch '<branch>'"
main_community`, or read the retired branch itself. What was asked for is in `requirements/`, how it works
now in `agent/areas/`. The long description each branch had here, with its dated changes, is
`git show 84778f9bf:docs/community/BRANCHES.md`.

What stays live in this file is the section **Known reds on main_community**, which the gate reads.

## Known reds on main_community

Failures that are not regressions, so the gate can tell a new red from an old one:

- **Unit and engine: none** since 2026-11-27 (`scripts/community/known-reds.txt` is empty and
  `known-reds.sh` passes only on a green suite).
- **E2e: none** since 2026-11-28 (run before a release, not by the scoped gate). `engine-boots` and
  `sky-cleanup` can flake under parallel load and pass alone; the runner retries each failed spec alone and
  reports it as flaky.
- The flakes, unit, engine and e2e, are listed in `agent/WORKFLOW.md`, Gate ("Known unit flake", "Known engine
  flake", "Known e2e reds/flakes"): re-run one alone before calling it red.

A data top-up is not finished until the data-pinned tests are re-measured against it: wiki typos are corrected
on the wiki and read back by a second delta run, and the fact pins, floors and census tests move in the same
work branch as the data (`agent/DATA_REFRESH.md`).

## Pull requests of the retired branches

On `jmoyers/everquest-companion`; left as they are. A `community/pr-*` branch holds an adopted pull request, vetted in
[ADOPTIONS.md](ADOPTIONS.md). The table of all the retired branches is `git show 94aa264c5:docs/community/BRANCHES.md`.

| Branch | Pull request |
|---|---|
| `wiki-scraper-fixes` | [#84](https://github.com/jmoyers/everquest-companion/pull/84) (issue #83) |
| `gear-tab-improvements` | [#31](https://github.com/jmoyers/everquest-companion/pull/31) |
| `gear-progression-plan` | [#36](https://github.com/jmoyers/everquest-companion/pull/36) |
| `map-improvements` | [#35](https://github.com/jmoyers/everquest-companion/pull/35) |
| `fix-ds-ever-struck` | [#61](https://github.com/jmoyers/everquest-companion/pull/61) |
| `fix-roster-overrides-ever-struck` | [#80](https://github.com/jmoyers/everquest-companion/pull/80) (issue [#60](https://github.com/jmoyers/everquest-companion/issues/60)) |
| `fix-self-dot-ticks` | [#81](https://github.com/jmoyers/everquest-companion/pull/81) |
| `fix-reward-chest-loot` | [#82](https://github.com/jmoyers/everquest-companion/pull/82) |
| `fix-alert-banner-captures` | [#78](https://github.com/jmoyers/everquest-companion/pull/78) (issue #53) |
| `fix-sky-turnin-undo` | [#76](https://github.com/jmoyers/everquest-companion/pull/76) (issue #72) |
| `fix-proc-debuffs` | [#77](https://github.com/jmoyers/everquest-companion/pull/77) (issue #69) |
| `fix-spells-us-column-shift` | [#88](https://github.com/jmoyers/everquest-companion/pull/88) (issue [#87](https://github.com/jmoyers/everquest-companion/issues/87)) |
| `fix-media-devices` | [#79](https://github.com/jmoyers/everquest-companion/pull/79) (issue #58) |
| `community/pr-16-setup-node` | [#16](https://github.com/jmoyers/everquest-companion/pull/16) |
| `community/pr-59-actions-cache` | [#59](https://github.com/jmoyers/everquest-companion/pull/59) |
| `community/pr-65-deploy-pages` | [#65](https://github.com/jmoyers/everquest-companion/pull/65) |
| `community/pr-70-npm-minor-patch` | [#70](https://github.com/jmoyers/everquest-companion/pull/70) |
| `community/pr-23-bundled-images-win32` | [#23](https://github.com/jmoyers/everquest-companion/pull/23) |
| `community/pr-63-bonus-exp` | [#63](https://github.com/jmoyers/everquest-companion/pull/63) |
| `community/pr-68-week-clears` | [#68](https://github.com/jmoyers/everquest-companion/pull/68) |
| `community/pr-47-hide-raid-targets` | [#47](https://github.com/jmoyers/everquest-companion/pull/47) |
| `community/pr-67-self-meter-name` | [#67](https://github.com/jmoyers/everquest-companion/pull/67) |
