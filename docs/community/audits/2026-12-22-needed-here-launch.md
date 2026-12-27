# Needed here on by default: what it costs at launch and on zoning (2026-12-22)

"Needed here" on the Overview loads the quest data (about 5 MB of JSON), the plan graph, the evidence, the zone pack and the
achievements book, and it is on for a fresh install. RULES.md rule 22: no feature may slow the launch. **Fixed:** the card starts
only once the window has had a quiet idle moment after hydration, at most 3 s later (`overviewWidgets.tsx`, `NeededHereWidget`).

**The rule for the next card:** a card that loads data must not land on the Overview's first ready. Measure it on against off, and
give it the same idle start.

## Figures

Medians [range], ms, 9 to 14 launches on a busy PC: compare medians only.

| | card off | card on, before the fix | card on, now |
| --- | --- | --- | --- |
| Serving to Overview ready | 424 [284 to 1,638] | 1,005 [238 to 1,526] | 521 [30 to 1,677] |
| Long tasks in that stretch | 66 | 344 | 82 |
| Card content ready, after serving | | 1,320 | 1,446 |
| Zone change: the card answered | | 495 | 628 [395 to 1,494] |

- First paint costs nothing either way: the card is not mounted while the Overview hydrates.
- The work itself is not smaller: 1 to 2 s of renderer CPU and about 20 MB of heap once it loads. Idle costs nothing.
- Zoning: about 0.2 s of renderer CPU over the next 5 s. The one long task of 150 to 250 ms is the zoning itself, card off too.

## How it was measured

The instrument is the version benchmark's `tests/e2e/perfTour.mts` (audits/2026-12-06-version-benchmark.md),
with: `--store <label=file>` seeds a label's store (one tree runs as two labels),
`--passes 0` skips the tab tour, `--zone-line "<text>"` appends a stamped line to the live log after the
settle and times the card's answer, and every launch records `marks` (first content, hydration's end,
the card shown and ready) and the memory at settled. Release builds (`perfTour.mts build --reuse-engine`
with the main clone's `engined.exe` copied in, when no engine input changed).

- Install: a scratch folder with copies of the owner's client files (`spells_us.txt`,
  `spells_us_str.txt`, `dbstr_us.txt`, `eqstr_us.txt`, `Resources/Collection*.txt`, the Drywrought
  `/outputfile` dumps including Achievements, both `LO*.ini`), no `maps/`.
- Log: a copy of a 68.5 MB log as the live log, no archive (a fresh install has none). The copy is replaced every launch.
- Fresh profile: card on is `{"schemaVersion":15}` (the store a fresh install writes: the default
  layout); card off adds `overviewLayout`, the default with `here` off. (perfTour's usual seed has no
  `schemaVersion`, so migration 14 to 15 would turn the card off: use `--store` for any card-on run.)
- Zone line: `You have entered Crushbone.` (the log's last zone is Butcherblock Mountains).

```sh
W=C:/git/everquest-companion/.claude/worktrees/<branch>
node --import tsx tests/e2e/perfTour.mts build --trees "$W" --target-dir <scratch>/target --reuse-engine
node --import tsx tests/e2e/perfTour.mts run --out <scratch>/results --runs 5 --idle 30 --settle 10 --passes 0 \
  --install <scratch>/install --logs <scratch>/pristine-logs --versions "on=$W,off=$W" \
  --store "on=<scratch>/on.json,off=<scratch>/off.json" --zone-line "You have entered Crushbone."
```

Pass `--versions` Windows paths (`C:/...`): Git Bash converts only the first `/c/...` in an argument.
