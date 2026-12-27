# `fold`: what the log's events add up to

`eqlog` turns the log's bytes into events. This crate folds them into state: the `EqModule` contract
and the registry (`src/lib.rs`), one module per file in `src/modules/`, and the combat engine in
`src/combat/`. `engined` runs it and serves it ([README](../engined/README.md)). The game's rules are in
[AGENTS.md](../../../AGENTS.md), "World-model laws"; each file's header has its own reasons.

The combat engine is not a module. It listens to the bus after every module, sits in `Fold`'s own
`combat` field, and has its own ops. No module reads it.

## Two rules that are not style

- **No module reads a clock.** Time comes from the log's stamps, or is handed in through `Fold::tick`,
  which only a live tail calls. `fold_bytes` never does. So a fold is a function of the bytes, which is
  what makes the checkpoint sound.
- **A module's state is a wire shape.** The protocol calls it "any JSON" and the app reads it as it is.
  Some modules publish an object, some an array: keep what is there.

## Adding a module

1. Look for the fact first: another module may already hold it.
2. Write `src/modules/<name>.rs` with an `EqModule`: `id()`, `on_event` (start with
   `self.seq = ev.seq()`, then match on `ev.kind()`), and `snapshot()` as `{ "seq", "state" }`. Put the
   reason for each odd rule in the header.
3. Save it. The checkpoint holds every module's whole state: derive `Serialize` and `Deserialize` and use
   `persist_state!`. `src/persist.rs` has the helpers for what a derive cannot say, such as map keys that
   are no strings, state two modules share, and one bucket per character.
4. Announce it: keep an `Announce` and call `changed` only where published state changes, and answer
   `published_seq` from it. Raising it on every event makes every panel fetch ten times a second.
   `src/announce.rs` has the reasons.
5. Register it in `registered()` at its place in `WIRING_ORDER`.
   `registration_follows_the_wiring_order_and_names_what_is_absent` fails if the place is wrong. The order
   matters: `met` comes after `kills`, `eventFeed` last. What the module needs besides the log is a new
   field on `ClusterDeps`.
6. Use the helpers that exist: `src/jsfn.rs` (zone tier, item names, spell rank), `eqlog::names`
   (`idKey`, `spellCanonKey`) and `eqlog::jsstr` (JavaScript's `\s`, `.`, `\b`, `\d` and `trim` are not
   Rust's). A second spelling is a second answer.
7. Test each rule: in `src/lib.rs`'s tests with hand-written events (`fold_lines`, `state_of`), or in
   `tests/` with real log lines.
8. A window reads it by its id. The cursor rules on the app side are in
   [engine-and-log.md](../../../docs/community/agent/areas/engine-and-log.md), "Cursors".

Optional parts of the contract: `snapshot_part` (serve one part, for a large state), `on_tick`,
`take_derived`, `as_defines` (take what the player set), `take_fires`, `take_cons`,
`install_knowledge`.

## Traps

- **An absent field is absent, never `null`:** `Option` with `skip_serializing_if`. The app tells the two
  apart.
- **Order a snapshot shows must be insertion order.** Use `JsMap`, never `HashMap`, where a map becomes an
  array. The order can matter without showing: the buffs model's map order decides the order of duration
  samples and of `buffExpired`.
- Published structs are `camelCase`.
- **Derived events** (`epoch`, `offlineGap`, `buffExpired`) reach every module after the event that caused
  them, with its `seq` and `ts`. Check whether your module must react: `epoch` resets, `offlineGap` pauses
  buffs.
- **A published `seq` is not always the event's.** `combo`, `character`, `respawn` and `buffTimers` publish
  their own revision, because something other than a log line can change them.
- **Two events spell one field differently.** `buffApply.candidates` holds objects,
  `buffWearOff.candidates` strings. The wrong accessor gives an empty list, not an error. When a check
  never fires, look at the shape you handed it first.

In the combat engine:

- **A call that looks like a read can change state.** `defender_label` goes through the world model, which
  retires old instances and takes the sighting's capitals as the display name, and `bump_target` keeps the
  first label it gets. Leaving such a call out changed fight names. Check what a call changes before you
  move or drop it.
- **A retirement is announced on a queue** that `EngineState` must drain after every world call that can
  retire. Otherwise a mezzed mob that aged out still holds its fight open.
- **Two name orders.** `buff_landing::compare_names` ignores spaces and punctuation, which is right for
  spells. `combat::collate` is for mob names, where a space sorts before a letter (`a willowisp` before
  ``Asaka L`Rei``).

## Proving it

- `cargo test -p fold` in `engine/`. Format only the files you touched (WORKFLOW.md, "Format Rust by
  file").
- **On a real log:** build `parity` in release and run it on a copy of the log:
  `engine/target/release/parity <copy> --snapshots`, or `--part <module>/<part>`. Save the output before
  and after a change and compare. Other flags: `--tz <zone>`, `--stages`. The output is the player's log
  in another form: keep it out of the repo.
- **The checkpoint:** `parity <copy> --resume-check 25,50,100` compares a resumed fold with a full one at
  those cuts. Run it after a change to a module's state.
- **To see that a check works, break something on purpose** and look at a number that is published. If
  nothing goes red, that log does not reach the code you broke; it says nothing about the check.

### The old oracle

`npm run oracle:rust-fold` and `oracle:rust-parser` (`tests/bench/rustParity.mts`) compare this crate with
output recorded from the TypeScript fold it replaced.

- The recordings came from the original author's log and are not in this repo. The recorder is gone, so
  they cannot be made again. Without them the commands cannot run; with them, give `--slices=<dir>`,
  `--goldens=<dir>` and `--tz=<zone>`.
- This crate has moved on by decision since then. The header of `rustParity.mts` lists the known
  differences; the list ends in 2026-10.
- **Never change a recording to make a run green.** If the old answer looks wrong, report it.
