# The checkpoint's file: which binary format and compression (2026-12-05)

The owner: "start with plain JSON but kick off an agent to create a open source binary format for speed and size", and later: a
binary format "as long as we are not sacrificing on too much performance here".

**Status:** the checkpoint is JSON today. The switch is agreed for later (B1 in
[the checkpoint plan](../plans/2026-12-05-engine-checkpoint.md), whose section "Later: postcard + zstd" lists what in the engine's
state must change first). Waiting on the owner: E2, and E1 if they meant our own format.

**The choice: postcard 1.x compressed with zstd level 3.** At a 99 MB log: 38.0 MB as JSON, 4.3 MB so; load 254 to 284 ms against
128 to 158; save about the same, and less of it on the ingest thread (53 to 61 ms against 90 to 97). At a 480 MB log: 162 against
18.5 MB, load 1.43 against 0.46 s, save 0.84 against 0.42 s.

## Compared, at the 99 MB log

| Format + compressor | File MB | Save ms | Load ms | Save peak MB |
| --- | ---: | ---: | ---: | ---: |
| JSON (exact floats) | 37.98 | 127-155 | 254-284 | 64.0 |
| JSON + zstd-3 | 6.06 | 209-237 | 317-378 | 102.1 |
| **postcard + zstd-3** | **4.33** | **146-160** | **128-158** | **30.1** |
| postcard + gzip-1 (pure Rust) | 5.24 | 135 | 146 | 24.1 |
| postcard + lz4_flex | 6.26 | 96 | 131 | 31.3 |
| bitcode + zstd-3 | 3.57 | 89 | 89 | 48.9 |

Every pair, both sizes, streaming, damage, struct changes and program sizes: [results.md](2026-12-05-checkpoint-binary-format/results.md).
The state was synthetic, shaped after `fold`; real engine output packs better (9.1 times with zstd-3 against 6.3), so these sizes are
an upper bound. Times move about 30 ms between runs. Most of a load is building millions of strings and map entries, whatever the
format.

## Rules the measurements give

- **Check the body's SHA-256 before anything is decoded.** Every format turned some damaged files into a wrong state without an
  error (postcard 36 of 300, bitcode 100, rkyv 93).
- **Take the unpacked size from the header and cap it** (refuse over 2 GiB or 64 times the stored length). One damaged byte made
  bincode 2 ask for 3.4 GB and lz4_flex's block API for 4 GiB.
- **A binary format does not notice a changed struct by failing** (rkyv reads garbage). The stamp and the codec's name in the header
  decide before the body is touched. `engine/Cargo.lock` belongs in the stamp, so a codec bump also refuses old files.
- **Streaming needs a `BufWriter` in front of the compressor:** many small writes straight into `GzEncoder` took 6.4 s instead of
  0.15. Streaming keeps a save at about 1 MB of extra memory (30 MB otherwise; 124 at a 480 MB log). postcard cannot load from a
  stream: the body is unpacked into one buffer first.
- **serde_json changes f64 values** without its `float_roundtrip` feature: 9% of test values came back one bit off. Binary formats
  keep the bits.
- `&'static str` fields cannot be read back by serde from any format. A path through `serde_json::Value` sorts a map's keys, and
  `JsMap` keeps insertion order.

## How to build it

- Body: on the ingest thread `postcard::to_allocvec(&state)`; on the writer thread `zstd::bulk::compress(&raw, 3)`, hash, temp file,
  fsync, rename. Load: header, stamp, codec name, length, hash, then `zstd::bulk::decompress(body, raw_len)`, then
  `postcard::from_bytes`.
- The header stays JSON, so a mismatch never reaches the decoder. A file of the other codec is one more reason for a full read.
- A Cargo feature on `engined`, `checkpoint-binary`, so the differential test runs with each codec before it becomes the default.
  `fold` never names a codec. A `parity --checkpoint-json <file>` for looking inside.
- `zstd` with `default-features = false`; `postcard` with `default-features = false, features = ["use-std"]`.
- Tests: save, restore, fold on, equal, per codec; a damaged byte refused by the hash; a huge claimed length refused; a codec
  mismatch.

## The candidates (checked 2026-12-05; check again before adding one, RULES.md rule 7)

| Crate | Licence | Verdict |
| --- | --- | --- |
| **postcard** 1.2.0 | MIT OR Apache-2.0 | take: serde, a written stable format (postcard.rs), streams, adds 288 KB |
| **zstd** 0.14.5 (zstd-sys: libzstd 1.6.0) | BSD-3-Clause (sys: and BSD-2-Clause) | take: best size and unpack speed, adds 460 KB. The first C code in the engine, built by `cc` with the Visual C++ tools the Rust target needs anyway. 16 advisories in 2026-10, all in parts not used here and fixed in this version |
| flate2 1.1.11 + miniz_oxide | MIT OR Apache-2.0 | the fallback without C: file 21% bigger, the same speed at 99 MB, about 0.2 s slower at 480, adds 99 KB, its CRC catches damage |
| bitcode 0.6.9 | MIT OR Apache-2.0 | runner-up: smallest and fastest, but no stable written format, no streaming, twice the save memory |
| rmp-serde 1.3.1 | MIT | slower than postcard, 1.6 MB of code |
| ciborium 0.2.2 | Apache-2.0 | keeps field names, loads as slowly as JSON |
| bincode 2 | MIT | unmaintained (RUSTSEC-2025-0141); 3.0.0 is an empty tombstone |
| rkyv 0.8.18 | MIT | its own derives on every type, five advisories in 2026; reading in place is no use, since the fold needs owned state |
| lz4_flex 0.14.2, ruzstd 0.9.1 | MIT | biggest files; ruzstd packs only at its fastest level |
| wincode 0.6.3, serde_cbor 0.11.2 | Apache-2.0; MIT/Apache-2.0 | young; unmaintained |

- postcard also brings cobs; zstd brings zstd-safe, zstd-sys and, for the build only, cc, find-msvc-tools, jobserver and pkg-config.
  `cargo add` also moved libc, js-sys, wasm-bindgen, bumpalo and pin-project-lite: hold them with `cargo update --precise`.
- BSD-3-Clause asks for its notice with the program, as MIT does for the crates already in the engine. The app ships no notice per
  crate today.
- A pure Rust backend is on its way inside the zstd crate (`rust-backend`).

**Why not our own format:** a hand-written writer and reader for about 550 types is the tax that removed the first checkpoint; our
own serde format would be postcard again, with its damaged-input bugs to find ourselves. The gain is at most 0.7 MB at the 99 MB log,
because the data sets the floor. It would be right only for a file that is appended to, read by TypeScript, or read in parts.

## Open questions for the owner

- E1. "create a open source binary format": adopt an open one (postcard, recommended), or did you mean design our own?
- E2. zstd puts a C library into the engine. Accept it (default), or stay pure Rust with flate2?
- E3 and E4 take their defaults: JSON first, then postcard + zstd behind the feature; postcard rather than bitcode.

## Measure again

A scratch crate, its source as text in `2026-12-05-checkpoint-binary-format/`. Copy the `.txt` files back to their names
(`bench-state.rs.txt` to `bench/src/state.rs` and so on), `cargo build --release`, then `binfmt-bench bench 1.0 3`, `stream`,
`corrupt`, `evolve`, or `real <parity --snapshots output>`. `sizeprobe` builds one program per codec to compare sizes.
