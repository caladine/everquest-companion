# The Rust Data Server ("the engine")

Status: **BUILT.** The fold runs in the Rust engine only; the TypeScript fold was deleted in JOS-499. The rulings, the shape, the eight
surfaces, the diff protocol and the cache laws below describe the engine that exists. "What is left" is the open work, with what the
"cutover ledger item N" in code comments stands for. The owner ratified the design on 2026-08-24 (ticket JOS-459).

## Why (one paragraph)

Every launch/relog/switch replays the whole game log on Electron main, throttled to 60% of one
core; field telemetry (two reports, `coincident: 0`) measured 250–1186 ms main-thread stalls in
the post-replay minute, and the bench reproduced the class locally (585 ms stall 12 s after
replayDone, fold's own worst block 8 ms). The owner's verdict: the architecture makes politeness
fragile — the fix is a boundary, not another throttle. The fold moves into one Rust process that
parses, aggregates, compresses, and serves; the UI becomes a query/subscribe client.

## Owner rulings (all dated 2026-08-24, binding)

1. **Rust from the get-go.** No TypeScript staging phase for the engine itself.
2. **A data server, not just a worker**: it owns parse → aggregate → compress → serve.
3. **Performance goals are enforced in this process, at the parse boundary** — self-measured,
   CI-gated, reported as telemetry. Never promised.
4. **The renderer never munges domain data.** No list filter/sort/aggregation client-side;
   views arrive filtered, sorted, windowed, render-ready. Enforce by protocol shape, payload
   budgets, and a lint rule failing builds on `.sort()`/`.filter()` over domain collections in
   renderer code.
5. **No caching** — except, later and only maybe, INSIDE the engine behind a store seam so
   transparent even the engine's own API layer cannot tell cached from computed. Design the
   state stores behind that seam from day one; build no cache now.
6. **Combat history is sacred**: lossless compression only (finalized per-second buckets → derived
   histograms is fine; caps are forbidden), no functionality loss ever.
7. **Transport: a local socket** (most cross-platform). Loopback TCP on 127.0.0.1 with a
   per-launch token; one connection per renderer, brokered by main.
8. **Encoding: JSON** for the API contract.
9. **Speech/audio stays app-side**; the engine emits alert fires only.
10. **Crash without a cache is acceptable** ("same as an app crash today — it would just take the
    UI down"). A respawn is a launch. The engine **dies with the app**.
11. **Migration order is immaterial — all of it is required.** Phasing below is for risk, not scope.
12. **Equivalence fixtures are slices of the owner's real log, never committed**; prove
    byte-identical semantics, then cut over fully — before/after dual-running is a proof phase,
    not a permanent shadow. The TS fold is deleted in the cutover release.
13. Adjacent standing laws that shape this program: the app is **never in the machine's mouse
    path** (JOS-370); no wiki scrapes or committed-data regeneration while the perf/equivalence
    baseline holds (owner freeze, lift is the owner's call).
14. *(2026-08-24, JOS-464 gate)* **Protocol source of truth is a neutral JSON Schema** in its
    own `protocol/` folder; TypeScript and Rust types are both generated from it, committed,
    and pinned by a staleness test (the telemetry-doc/data-weight house pattern). Neither
    language is privileged.
15. *(2026-08-24, JOS-464 gate)* **Framing is one JSON message per line — behind a swappable
    transport adapter.** The owner's constraint verbatim: "make sure the way this works we
    could change the wire method at a later date and need to just swap an artifact. im
    thinking over the open internet via websockets etc." Nothing above the adapter may know
    the framing or the socket; a future WebSocket transport is a new adapter on each side,
    with the schema artifact and everything above it unchanged.
16. *(2026-08-24, correction)* **PowerShell was the AV trigger, not child processes** —
    JOS-182/184 removed `powershell.exe`/`reg.exe`/`wmic` launches because *those binaries*
    trip heuristics. A shipped Rust engine child process is acceptable; it must simply never
    shell out to PowerShell, and it joins the code-signing set like any shipped executable.
17. *(2026-08-24, JOS-464 shape ratification)* The wire shapes as built: uniform
    `{id, op, params}` request envelope; everything the engine sends carries one `kind`
    discriminant; rows are `{key, cells}` (identity outside the data); epoch messages are
    connection-wide and carry no request id; **`pct` is a float** (the owner overturned the
    worker's integer call — examples use fractional values so fixtures stay byte-verbatim
    across languages). The committed `protocol/fixtures/` are the verbatim truth over any prose.
18. *(2026-08-24, strengthens ruling 5)* **The parse-once cache is a stated later goal, not a
    maybe.** The owner's words: "our goal later is to build a cache underneath the datastore
    that requires us to parse up to a message only once… i want to think about cache semantics
    so that even within the rust apis/process, the caller doesn't need to think about it much."
    Build no cache now — but every interface is designed so a cache can appear underneath it
    TRANSPARENTLY, including to the engine's own internal callers. See "Cache transparency"
    below.
19. *(2026-08-24)* **The app's performance surface includes the engine's own numbers in the end
    state.** Owner verbatim: "the performance chip should incl perf of the server in end state."
    Surface 8 (`perf.budgets`/`perf.timeline`) is not just CI plumbing: the in-app performance
    panel and bug reports carry engine-side metrics (fold rate, serve latency, budget status)
    exactly as they carry main/renderer stalls today. Lands with phase 3; the JOS-458 instrument
    family becomes engine-native and stays user-visible.
20. *(2026-08-24)* **The owner is informed explicitly when the real client first tests against
    the server** — the moment a renderer surface reads the live engine (start of the phase-3
    cutover), not after. Standing notification obligation on the integrator.
21. *(2026-08-25, answering the lastPlayed sheet item)* **The server owns log-file facts.** Owner:
    "the server should be the one reading the log file, rather than the app reaching in… reported
    so the app can use it to display and choose the correct character on launch." The engine stats
    the file it owns and REPORTS the fact (health/attach surface, later a `logs.list` discovery
    surface); `lastPlayed` leaves the app's fold path at cutover; an mtime never enters fold
    state (it stays a served process fact, ruling 18 intact). Direction: log DISCOVERY itself
    migrates server-side — launch-time character choice becomes a served answer.
22. *(2026-08-25, answering the heartbeat sheet item)* **Thin client, ratified harder.** Owner:
    "it seems more and more like most of that business logic should live in the rust server and
    that the client should be relatively thin." The engine ticks its own modules while LIVE with
    its own clock (historical replay stays clockless — the equivalence law is untouched); alerts
    evaluate engine-side and FIRE over the stream; buff/timer/expiry logic lives engine-side and
    renderers subscribe to served views; the app keeps only OS surfaces (audio/speech playback,
    overlay windows, tray, presence, updater) per ruling 9. The app-side alert system reduces to
    "receive fire → make sound/show window".
23. *(2026-08-25, decision sheet 1a)* **The APP names the log directory.** `logs.list` discovery:
    the app pushes the directory path to the engine from its own settings (the store stays
    persistence truth per verdict 3; the engine never reads a settings file, and a fresh install
    has a list before any attach exists). The engine scans it and serves the list; launch-time
    character choice becomes a served answer (ruling 21's direction, now concrete).
24. *(2026-08-25, decision sheet 2a)* **The alert-arming window stays as shipped** — audio hands
    over on the supervisor's READY edge; the bounded catch-up gap is accepted. Owner verbatim:
    "we wont-be switching engines mid stride at all. i'm not releasing until this is done and
    tested." The residual dissolves at the deletion release (no TS evaluator to arm from), and
    go-live arming's mid-session ownership swap is rejected with it.
25. *(2026-08-25, decision sheet 3a)* **Render-cell locale is fixed en-US.** Cutover-ledger item 9
    closes. A pushed OS locale, if ever wanted, is a later additive attach field and a versioned
    impure input per cache law 4 — not built now.
26. *(2026-08-25, decision sheet 4a)* **The goldens outlive the TS fold as a one-release safety
    net.** On the commit before the deletion lands, `oracle:record` re-baselines the six slices'
    goldens (gitignored, machine-local); the slimmed engine-vs-goldens harness
    (`oracle:rust-fold`, no TS arm) gates the deletion release and phase-4 stabilization, then
    retires when CI budgets land. No Rust-side recorder is built unless the net is later made
    permanent.
27a. *(2026-08-26, decision sheet 7a)* **1.11.0 ships at the measured fold speed; the combat-
    allocation lever lands right after.** The typed event stream (JOS-505) took the 209 MB fold
    31.07 s → 23.63 s; G3 (<20 s) is 3.6 s short, the remaining gap is named to file and line
    (per-event heap allocation in combat), and the owner's ruling is ship-then-optimize: "lets do
    the combat alloc work right after ship. ship first." The CI budget floor holds the line
    meanwhile.
27. *(2026-08-25, decision sheet 5a/6a — the deletion release's two gaps)* **Fire frames reach
    word parity, and it is RELEASE-GATING.** The `fire` frame is extended so everything the
    retired TS evaluator could speak rides the frame — captures, the `{target}`, the resolved
    spell name, `dueAt` — and the app speaks the full words again. Owner verbatim: "we're not
    releasing without full parity." Dispatched immediately as its own ticket rather than waiting
    for the deletion to merge. And **mob cards' "seen it drop" is wired in the deletion release
    itself** (6a): the app-side mob read takes `knowledge.mob`'s `dropsSeen` — the op already
    served it; only the read was missing.

## The shape

```
EverQuest client ──appends(sync, game thread)──> log file
                                                    │ reads bytes
        ┌───────────────────────────────────────────▼────────────────────────────┐
        │  DATA SERVER — one Rust process, below-normal priority                 │
        │  Tailer/Scanner → Parser → Fold (20 modules + combat engine)           │
        │        → Projections/Views (filtered, sorted, windowed)                │
        │  Knowledge corpus (items/spells/mobs/quests) lives here                │
        │  Budgets enforced here; [future cache behind the store seam — dashed]  │
        │  API server: query · subscribe · command  (JSON over local socket)     │
        └───────▲──────────────────────────────────────────────▲─────────────────┘
                │ supervises (spawn/respawn/token)             │ direct channels: views + diffs
        Electron main (window mgmt, OS: overlays,       Renderers (React): query/subscribe
        presence, tray, updater, audio out — no         hooks, loading/error/reconnecting
        game data, ever)                                states; never munges domain data
```

## The eight API surfaces

1. **Session & Control** (command): `session.attach(logPath)` — begins tail+fold, PREEMPTS any
   in-flight attach (last pick wins, never queued — JOS-457's generation ownership becomes
   protocol law); `session.progress → stream` (drives loading UI); `session.health`.
2. **Views** (query+subscribe): the heart. `view.query({source, filter, sort, window})` and
   `view.subscribe({...}) → stream`. Every list in the product becomes a view descriptor.
3. **Live World** (subscribe): character, zone, buff/debuff timer rows, roster. Silent during
   folds *by protocol*.
4. **Combat & Analytics** (query+subscribe): `combat.live → stream` (meter rows), historical
   `combat.encounters`, `combat.drilldown(id)`, `progress.levels` / `progress.xpRate(window)`.
5. **Knowledge** (query): `knowledge.item/spell/mob(name)`, `knowledge.search({...})` — the
   committed corpora move engine-side, indexed once, queried on demand (deletes ~12 MB from
   main's heap and eventually the renderer bundle's copies too).
6. **Alerts & Rules** (command+stream): `alerts.define(rules[])` evaluated at fold time,
   live-only by boundary law; `alerts.fires → stream`; app plays audio.
7. **Ingest** (command): `ingest.watch(kind, path)` for `/outputfile` dumps; `ingest.status`.
8. **Observability** (query+stream): `perf.budgets`, `perf.timeline` — the JOS-458 instrument
   family becomes engine-native; bug reports attach it, CI gates on it.

## The subscription diff protocol

Rules: **(1)** reset-then-diffs — every subscription opens with a full `reset` of the window;
**(2)** newest-wins coalescing per batch (~10 Hz live); an `update` op carries only changed
cells; **(3)** every message carries `epoch` — the world's generation; a character switch or
engine restart bumps it; the client drops state and takes the fresh reset; **resume is always
re-query** (reconnect-after-crash ≡ character switch); **(4)** rows are render-ready.

```jsonc
// subscribe — every request is {id, op, params}; the reply restates nothing (the op of the
// request whose id it names decides the result shape)
→ {"id":7,"op":"view.subscribe","params":{"source":"loot.ledger",
   "sort":[["at","desc"],["seq","desc"]],"window":{"offset":0,"limit":50}}}
← {"kind":"reply","id":7,"ok":true,"result":{"subscription":7,"subscribed":true}}
← {"kind":"reset","id":7,"epoch":3,"total":1834,"rows":[{"key":"loot:9412","cells":{...}}, ...]}
// live diff (a kill drops loot into a newest-first 50-row window). Rows are {key, cells}: the
// identity lives OUTSIDE the data so a reset row and an update apply the same way.
← {"kind":"diff","id":7,"epoch":3,"total":1835,"ops":[
   {"op":"insert","before":"loot:9412","row":{"key":"loot:9413","cells":{...}}},
   {"op":"drop","key":"loot:8790"}]}
// meter tick (10 Hz, changed cells only)
← {"kind":"diff","id":12,"epoch":3,"ops":[
   {"op":"update","key":"ally:Primitive","cells":{"damage":184220,"dps":412.6,"share":0.38}},
   {"op":"insert","after":"ally:Rowel","row":{"key":"pet:Vibartik","cells":{...}}}]}
// character switch / engine restart — epoch messages are CONNECTION-WIDE (the one stream message
// with no id); progress pct is a float (owner ruling 5b), fractional in examples so the fixture
// round-trips byte-verbatim through both languages
← {"kind":"epoch","epoch":4,"reason":"attach","progress":{"pct":62.4,"events":1571003}}
← {"kind":"reset","id":7,"epoch":4,"total":0,"rows":[]}   // per subscription, when the fold lands
```

These four moments are committed as `protocol/fixtures/01-04` and round-tripped by both languages'
suites — the fixtures, not this prose, are the verbatim truth (owner ratification 2026-08-24:
uniform `params` envelope; one `kind` discriminant on everything the engine sends; `{key, cells}`
rows; connection-wide epoch messages; float `pct`).

## Cache transparency — the parse-once goal (ruling 18)

The destination: an engine that parses any given log byte **once, ever**, with a cache under the
store seam so transparent that even the engine's own internal callers cannot tell cached from
computed. The first such cache is built: a launch resumes from a saved engine state (`engined/src/checkpoint.rs`,
[the fork's plan](../community/plans/2026-12-05-engine-checkpoint.md)). These laws are what made it possible:

1. **Determinism IS cacheability.** A checkpoint of fold state at byte offset N is only sound if
   the fold is a pure function of the bytes — which is exactly what the golden oracle already
   enforces (no wall clock, no host locale, no slicer dependence). Every determinism pin is also
   a cache-correctness proof; treat any new nondeterminism as a cache bug, not a style issue.
2. **Reads go through one door.** Internal Rust callers ask a store/world handle for state —
   never reach into a module's fields, never hold state derived from raw events across calls.
   The handle answering from a memoized checkpoint instead of a fresh fold must be unobservable.
3. **State is addressed by (log identity, byte offset).** The tail mark, the slice manifest, and
   any future checkpoint all speak the same coordinates: byte offsets on line boundaries. Keep
   it that way — an interface that addresses state any other way (wall time, "current") is
   hiding the coordinate a cache would key on. ("Current" = "as of the tail offset", and APIs
   should mean that explicitly.)
4. **Impure inputs are versioned inputs.** Anything pushed into the engine that changes parse or
   fold output (spell-db overlays, `*.define` commands, corrections) is part of the cache key.
   Keep such inputs few, explicit, and hash-friendly (full-set replace semantics — see command
   idempotency below), and never let a new impure input sneak into the parse path silently.
5. **A cache invalidates by version, never by patching.** Engine build + schema version + input
   hashes make the key; a mismatch is a full re-fold (which is exactly a launch). No incremental
   repair of stale state, ever — the crash-respawn story and the cache-miss story are the same
   story.

## Program feedback loop — ergonomics reviews after every worker

Standing practice (owner directive 2026-08-24): after each worker reports, mine the report for
protocol/doc changes — worker friction is design signal — and check it against how modern
sync-engine projects (Linear's sync engine, Replicache/Zero, Figma's LiveGraph) think about the
same problems. Gleanings land here; shape changes go through the owner.

From the first two workers (JOS-464/465), now law for later phases:

- **Codegen house rules (typify/json-schema-to-typescript friction, learned the hard way):** no
  cross-file `$ref` (bundle before generating); tag properties are single-member `enum`s, never
  `const` (typify lowers `const` to `serde_json::Value` and variants collapse); a multi-type
  scalar becomes `f64` in Rust — any type where integer identity matters gets a hand-written
  replacement à la `Cell`; generation ends in rustfmt, so the toolchain pin is load-bearing.
- **Test doubles must be as rude as the OS.** A `Cursor` over a complete buffer quietly grants
  the one property a real socket never provides (whole-message reads). `OneByteAtATime` in
  `engine/crates/protocol/tests/transport.rs` is the required harness for any framing work; the
  slicer-arm sweep is its fold-side sibling.
- **Commands are idempotent full-set replaces** (`alerts.define` carries the whole rule set, not
  a delta). This is the Replicache-family lesson: replayable, order-collapsing commands make
  crash-respawn trivial (replay the latest definitions) and make command inputs hash-friendly
  for ruling 18's cache key.
- **Resume-is-requery is the honest v1** of what Linear ships as "delta catch-up since
  lastSyncId, rebootstrap when too stale" — we ship only the rebootstrap arm, by ruling. If
  phase 3 measures reconnect cost worth optimizing, the upgrade path is a per-subscription
  monotonic sequence number on diffs; that is a schema version bump designed to be additive,
  not a rethink. Do not build it speculatively.
- **The UI is a cache of server truth** (the Figma/Linear framing) — we are stricter: the
  renderer never even re-derives (no munging, ruling 4). Any future "make the client smarter"
  proposal should be read against that ruling first.

From the phase-0/1 wave (JOS-466/467/468/469), added to the ledger:

- **An untagged union with `deny_unknown_fields` cannot answer `unknownOp`.** A request naming an
  op the build lacks fails to deserialize as a whole message and takes its `id` with it — and an
  error that cannot name a request id is a client that hangs. The receiving side keeps the raw
  frame alongside the typed parse and reads exactly `id`+`op` from it after the typed parse fails
  (engined's `ops::classify`). Known-op lists come from the generated tag enums, never literals.
- **Schema gap noted for phase 3:** `session.progress` acks with `SubscribeAck` (semantically
  exact — progress IS a subscription to the connection-wide channel); if the views work wants a
  dedicated ack arm, add it then.
- **Redact child streams at the door.** A child process can echo its own stdin — the first real
  boot proved it, putting the launch token one report away from `errors.log` and the fleet. Every
  line off a supervised child's stdout/stderr passes `redactToken` before anything reads it.
- **The JS↔Rust semantic divergence catalogue** (eqlog's `jsstr.rs`, each measured): JS `.`
  excludes FOUR line terminators (the regex crate's excludes one — embedded bare CRs in chat
  lines parse to nothing in TS and must in Rust too); JS `trim`/`\s` is the ECMA set, not
  Unicode `White_Space` (disagrees in both directions: U+FEFF, U+0085); `JSON.stringify` escapes
  only `"`, `\` and C0. And **key order is a code-path property, not a type property** — TS
  object literals serialize in per-branch insertion order, so byte-identical Rust serializes
  key-by-key at the branch, never via a derive.
- **`app.getAppPath()` is not the checkout on every dev launch** — against a built
  `out/main/index.js` it is that directory. Resource probes take `appPath` + `cwd` +
  `resourcesPath` (the `bundledImageRoots` trio).
- **A rejected token arrives as silence-then-FIN** — a clean close the transport rightly does not
  report as an error. Anything probing "is it up" must watch the close itself or the commonest
  refusal becomes the slowest timeout.

From the connect-and-serve wave (JOS-478/479/480):

- **An unknown filter/sort field is `badParams`, never accept-and-ignore** — serving every row
  while the client believes it filtered is the one answer that cannot be debugged. Consequence:
  the subscribe example below carried a `filter` the loot source doesn't serve; corrected to the
  descriptor a real client sends. A QUERY FIELD is not a RENDER CELL (`at` sorts as an instant,
  renders as prose) — every new source must declare both sets, and the split deserves a schema
  home eventually.
- **Every sort ends in the source's tiebreak** so order is total — EQ stamps to the second, and a
  shuffled window is diff churn. COROLLARY (JOS-484, caught by the DOM oracle's first run): a
  descriptor that wants newest-first must say so in BOTH terms — `[["at","desc"],["seq","desc"]]` —
  because the source tiebreak is ASC and a one-term `at desc` orders each same-second corpse
  group backwards. The worked example above is corrected.
- **Live-mode facts the equivalence oracle cannot see**: the app's wall-clock heartbeat and the
  mtime-in-fold (`lastPlayed`) surfaced only when the REAL client compared worlds — the two folds
  agree exactly; the machinery around them differed. Owner sheet items; the probe stays a neutral
  instrument with exemptions dated and path-pinned in the spec, never in the probe.
- **Queue time is named as queue time** in serve measurements — a coalescing cadence must never
  read as compute (ruling 19 discipline, first light: 29 µs fold-to-frame for a 3-row window off
  a 139,864-event fold).

From the JOS-497 wave (worker friction, all verified):

- **A relative `CARGO_TARGET_DIR` plus `--manifest-path` multiplies directories.** The combination
  resolves against the cwd and created an UN-IGNORED `engine/engine/target-verify` — the
  5,118-artifact hazard again. In a WORKTREE the precaution is unnecessary anyway: the worktree's
  own `engine/target/` is not the owner's locked directory. Brief law: workers in worktrees use
  the default target dir; only main-checkout cargo needs `target-verify`, and then as an ABSOLUTE
  path.
- **`tests/bench/rustParity.mts` hardcodes `engine/target/release/parity.exe`** and ignores
  `CARGO_TARGET_DIR`; a redirected build makes the oracle fail as `parity --snapshots exited
  null` — a spawn failure wearing a divergence's clothes.
- **The oracle needs BOTH fixture dirs** (`slices/` and `goldens/`), and junctioned fixtures fail
  on `character.logPath`: the golden encodes the recording checkout's ABSOLUTE log path. Worktree
  runs pass `--slices=`/`--goldens=` at the real dirs instead. The absolute path inside a golden
  is a recorded wart — the deletion release's golden work normalizes it or documents it.
- **Worktrees containing junctions must never be `rm -rf`'d** — unlink with `rmdir` first and
  verify the targets survived.

From the JOS-500/501 wave (all verified in the doing):

- **A FIELD DESCRIPTION IN THE PROTOCOL SCHEMA IS ONE PARAGRAPH.** A multi-paragraph description
  breaks the RUST build, because typify renders it into a doc comment and rustdoc then runs the
  fenced content in it as a DOCTEST. Prose that happens to contain an indented line becomes a
  compilation unit. Say it in one paragraph, or say the rest in the file that reads the field.
- **`rustc` REJECTS BiDi CODEPOINTS IN LITERALS** (the `text_direction_codepoint_in_literal` lint,
  deny-by-default since the Trojan Source disclosure). A sanitizer test whose fixture contains a
  real U+202E cannot be written as a literal at all: build the data with `format!` and explicit
  `\u{202e}` escapes. This is the Rust twin of AGENTS.md's no-raw-control-bytes rule, and it is
  enforced by the compiler rather than by a reviewer.
- **`cargo` IS NOT ON THE Bash TOOL'S PATH.** It lives in `~/.cargo/bin`, which the Bash tool's
  environment does not carry; PowerShell needs an explicit prepend
  (`$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"`). `scripts/build-engine.mts cargoBinary()`
  is the one resolution the repo shares between the shipping build and the e2e harness — reach for
  it rather than assuming a PATH.
- **A GOLDEN RECORDS THE RECORDING CHECKOUT'S ABSOLUTE `logPath`**, so a worktree run must pass
  `--slices=`/`--goldens=` at the REAL directories or `character.logPath` diverges for a reason that
  has nothing to do with the fold. Keep that flag discipline documented wherever the oracle is
  invoked; the absolute path inside a golden is a recorded wart rather than a fact about the world.
- **`cargo test --workspace` BUILDS DEBUG, and a performance budget must know which profile it is
  in.** JOS-501's budget went red on its first CI run at 0.45 MB/s against a 1 MB/s floor — the
  floor working exactly as designed, in the wrong job. Anything asserting a rate belongs behind
  `cfg!(debug_assertions)`, measuring in both profiles and judging only in release. The ~17× gap it
  prints is also the most useful single number about this engine.
- **A FAIL-SAFE FILTER NEEDS A TEST ABOVE IT.** `errorReports.ts wireCrumbs` drops any breadcrumb
  kind the wire contract does not admit — correct, because dropping a crumb beats failing a crash
  report — and that is exactly why nobody noticed when JOS-499 changed the producer and every report
  for a whole release shipped `breadcrumbs: []`. When a component's failure mode is silence by
  design, the thing that keeps it honest is a test comparing producers against contracts, not a
  reader.

From the JOS-502 wave (surface 8's completion — all verified in the doing):

- **`engined` IS A BINARY CRATE, so an integration test cannot import a constant from it.** There is
  no lib target, and adding a library facade to the shipped process for a test's convenience is the
  wrong trade. When a fact must live both in `src/` and in `tests/`, write it twice and make the
  duplication SELF-CHECKING — `tests/budget.rs` now asks the running engine to render its own
  ceilings and fails if either has drifted from the constant it asserts. That is the repo's existing
  pattern for a two-homed fact (a generated file pinned by a staleness test), reached from a
  different direction.
- **A CUMULATIVE MAXIMUM IS NOT INVERTIBLE, and that decides where a windowed extreme is
  accumulated.** A ring sampling a counter can derive any SUM by subtracting its own last reading, so
  frames and bytes cost the hot path nothing. A worst-case cannot be recovered that way — a
  cumulative worst of 56 ms says nothing about which window set it — so exactly one field has to be
  accumulated beside the counters and drained by the sampler. Worth stating because the instinct is
  to drain all of them, which would make every reader's numbers depend on who asked last.
- **A HISTORY IS A LEAK UNLESS THE BOUND IS THE FIRST DECISION.** `views::Timeline` is fixed-capacity
  with the oldest moment DROPPED rather than folded into a summary, because a summary of aged-out
  history is a second, subtler accumulator that also grows. And a quiet window is RECORDED as quiet:
  a ring that skipped its empty samples would compress a two-minute lull into no space at all and
  make the busy moments either side of it look adjacent.
- **A PERFORMANCE ANSWER READS A CLOCK IT IS GIVEN, NEVER ONE IT TAKES.** The ring is stamped with
  process uptime passed in from the caller. Three things fall out at once: no wall clock anywhere
  near a performance path, nothing on the wire that says when a person was playing, and every ring
  test is integer arithmetic with nothing sleeping in it.
- **A RENDER-READY DIAGNOSTIC IS RULING 4 APPLIED ONE SURFACE OVER, AND IT PAYS.** `perf.budgets`
  serves `limit` and `measured` as strings the ENGINE formatted and `verdict` already decided,
  because the comparison is arithmetic, the two budgets are in different units, and the caveat that
  stops each number being misread is prose. The test of whether that was right: a third budget ships
  without one line changing in the renderer.
- **A CAVEAT BELONGS ON THE ROW, NOT IN THE PLAN DOCUMENT.** Both known softnesses in these numbers
  (the serve latency including the coalescing beat; the fold-rate floor sitting an eighth under the
  measurement while G3 is unmet) now ride as the budget's own `note` and draw as the panel's tooltip.
  A design doc is not open at the moment somebody reads a number.
- **A GUARD-MATRIX COLLISION IS CHEAPEST TO AVOID IN THE SCHEMA, NOT IN THE GUARD.** `perf.snapshot`
  restating `HealthResult`'s facts is what forced health's guard down to `'uptimeMs' in r && !('serve'
  in r)`. Two more results restating `uptimeMs` in the same spirit would have made that negation grow
  a clause about shapes it has nothing to do with — so the two new results carry the epoch and
  deliberately not the uptime, and the schema says so where the decision was taken.
- **DEAD TEST CODE ROTS, AND IT ROTS SILENTLY IN THE DIRECTION OF PASSING.** `enginePerfSteps.mts`
  was written for a spec JOS-499 deleted; nothing took its place, two documents named two DIFFERENT
  live hosts for it, and neither was true. Unrun, it had also gone stale in content — still demanding
  a parity verdict that stopped being possible the day there stopped being two folds to compare. This
  is JOS-501's `wireCrumbs` lesson in a second place: when a component's failure mode is silence,
  what keeps it honest is somebody RUNNING it. A steps module with no importer should be as loud as
  an unused export.
- **AN ADDITIVE FIELD ON A SIZE-CAPPED BLOCK MUST RE-PRICE THE CAP, AND BY MORE THAN IT NEEDS.**
  JOS-458 left `MAX_PERF_BYTES` with 105 bytes of adversarial headroom and wrote the instruction into
  the comment; JOS-502 was the next field and followed it (8 KB → 9 KB, ceiling 8,430). The part
  worth generalizing is the margin: a cap with a hundred bytes of slack is one the next honest
  addition trips for no reason anybody can act on, which teaches the next author to raise it by feel.
- **A CEILING IS A CLAIM ABOUT WHAT A FIELD MEASURES, so a group of same-typed fields must not
  inherit one by default.** Every duration on the bug report's engine block took the block's
  existing one-hour bound, and for the COSTS (a scan, a catalog build) an hour is absurdly generous
  on purpose. `behindMs` is not a cost — it is the distance from now to the last line the log has —
  so a user who last played on Tuesday has a real reading of several days, and this repo's OWN e2e
  fixture reports 23.4 days. Under the inherited bound every one of those readings was silently
  dropped (the helper omits rather than clamps, which is right), and "the engine is three days
  behind the log" is one of the strongest sentences a stalled-app report can carry. **Found by
  reading the e2e's verbatim output rather than by a test**, which is the transferable part: the
  panel printed the number the block was throwing away, on the same screen, in the same run.
- **A VALIDATOR THAT RECONSTRUCTS IS ALSO A VALIDATOR THAT SILENTLY DROPS.** Everything on this
  feedback wire is rebuilt field by field rather than copied, so an unknown key cannot ride into a
  stored report — which also means a NEW field is discarded without complaint until somebody adds its
  validator. The additive property and the silent-drop failure are the same mechanism, and the second
  one is only caught by a round-trip test.

## Boundary verdicts (each resolves a census finding)

1. `combat.snapshot(now, opts)` — the only wall-clock-parameterized read: the now-evaluation
   moves server-side; fight/scope selection become subscription parameters, not app state.
   **SETTLED (JOS-485).** The op takes NO instant and the reply states the one the engine used:
   the process's own wall clock while the tail is live, `fold.last_ts()` at every moment before
   that. The discriminator is structural rather than a status copy — `EventSink::tick` is
   unreachable from the historical scan, so "has this sink been ticked" IS "is this world live" —
   which leaves the replay path a pure function of its bytes and the oracle untouched. Selection
   is an OP parameter (`opts.selectedId`) today; making it a SUBSCRIPTION parameter is the
   `combat.live` follow-up, whose source serves the default selection and nothing else so far.
2. The conCard hook (fold synchronously calls INTO Electron today): inverts to a server-emitted
   `world.conCard` stream event carrying the fully resolved card (resist profile joined
   engine-side); main only opens the overlay window.
3. Store-owned prefs the fold reads (alert defs, buff trust, respawn prefs, combo corrections,
   roster edits): store stays app-side as persistence truth; each is pushed into the engine as a
   `*.define` command on change. The engine never reads a settings file.
4. Fold-owned persisted artifacts move INTO the engine with their IO: resist ledger,
   message-overlay register, and the log tail mark (the engine owns the tail).
5. Item/mob knowledge caches + the ownLoot index: engine-owned (the mutual dependency dissolves
   in-process). The wiki FETCH stays app-side in v1 — app fetches on an engine miss-event and
   pushes the result in — so the engine ships without a network stack. Scrape throttles preserved.
6. `sessionMark` is a command with an accepted/refused reply; marks stay ephemeral (replay
   determinism).
7. The client spell table (`spells_us.txt`) parse is engine-owned.
8. Renderer-bundled corpora (mobs/quests JSON) move behind Knowledge queries during phase 3.

## The census (what moved, what stayed)

"The census" in code comments is the count taken before the move: 20 modules, the spell database and the combat engine moved; 18 places
in main read fold state synchronously, of which three were real questions (now ops) and the rest mirrors (now pushed streams); about 120
of the IPC channels had nothing to do with the fold and stayed.

## The equivalence oracle

The move was proved, not judged: six slices of the owner's real log, cut on day boundaries for their different mechanics, had to give the
same events byte for byte and the same snapshots per module, at adverse split points too. The slices and goldens are local only
(`tests/bench/fixtures/`, never committed). `npm run oracle:rust-parser` and `oracle:rust-fold` still run them; nothing gates on them
now that there is one fold.

## What is left

The code cites the items of the old "cutover ledger" by number. Those still open:

- **Item 3, the view sources.** The renderer still works out rows no served source gives it. The size of the item is the number of
  `eqc/no-domain-munging` exemptions, which `tests/domainMunging.test.mts` lets only shrink. Missing: fights and their drill-down and the
  incoming meter as views of their own (the `combat.snapshot` op carries both), and effect classes and rank lines in `knowledge.spell`
  (named in `src/main/appSpellDb.ts`).
- **Item 8, the bundled corpora.** `mobs.json`, `posky.json` and `bosses.json` (about 3.7 MB) are still in the renderer, because mob
  search, item sources and the whole Sky tab are catalogues in memory with no query to replace them.
- **Two named gaps** that need an engine command: the event feed has no row for a fire the app detects itself (a boss defeated, a quest
  complete; `src/main/ipc/alerts.ts`), and an inventory dump written in the middle of a session does not re-arm the sorting of clickies
  until the next full read (`src/main/session.ts`).
- **The fold's speed goal (G3) is not met.** 199.6 MB took 52.5 s (3.8 MB/s) against a goal of 20 s, before the saved state. Whether 20 s
  is the right number is the owner's to say. `npm run budget:g3` measures it.
- **No measurement of serving alone.** `foldToFrameUs` includes the 10 Hz beat (52 ms for a one-row change is a beat, not work). A second
  instant at the start of building a frame would split them. The performance panel says so on the row.
- **Not measured:** main's p95 under 50 ms while the engine folds, the other half of the original goal.

Closed: item 1 (live tail), 2 (the `*.define` commands: a full set each time, never a change), 4 (streams), 5 (`useView`; the loot ledger
was first), 6 (main's synchronous readers, and the resist ledger and learned messages written by the engine), 7 (`perf.budgets`,
`perf.timeline`), 9 (dates and numbers are en-US, ruling 25).

What deleting the old fold taught: the audio went through the module being deleted (`playEngineFire` called `alertsModule`), so the
deletion would have silenced every alert. Read what calls a module before removing it, not only what imports it.

## Related

The data-weight ledger is `npm run gen:data-weight`.
