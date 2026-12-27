# The natural voice's downloads: the voice runtime pack and the Kokoro mirror

The installer carries no speech engine. onnxruntime-node (with onnxruntime-common) and phonemizer are devDependencies. A packaged build
downloads them as the voice runtime pack, together with the Kokoro model, when a player turns the natural voice on. Dev, e2e and the
unit tests load them from node_modules. Code, in `src/main/speech/`: `pinned.ts` (the pins), `runtimePack.ts` (unpacking, where the engine
loads from), `provision.ts` (the download), `worker.ts`, `vcRuntime.ts` (the Visual C++ runtime from Microsoft); and `src/main/ipc/speech.ts`.

## What is published, and where

| Tag (fork releases) | Assets | Pinned in |
| --- | --- | --- |
| `voice-model-v1.0` | `kokoro-v1.0.int8.onnx`, `voices-v1.0.bin`: byte-identical mirror of thewh1teagle/kokoro-onnx `model-files-v1.0`, same sha256 | `KOKORO_MODEL`, `KOKORO_VOICES_PACK` |
| `voice-runtime-ort<ort>-ph<phonemizer>` (now `voice-runtime-ort1.31.1-ph1.2.1`) | `<tag>-win-x64.zip` | `VOICE_RUNTIME_PACK` |

- Both are published. **Every pinned URL must answer before a build with that pin reaches players:** until then the natural voice download
  fails with "HTTP 404" and the Windows voice keeps speaking. `publish-release.sh` refuses a release until they answer.
- The pack: onnxruntime-node (win32/x64, minus `dxcompiler.dll`), onnxruntime-common, phonemizer, `THIRD_PARTY_NOTICES.txt`. 49.6 MB unpacked,
  21.0 MB zipped.
- **Never Microsoft's Visual C++ runtime DLLs** (owner): redistributing them is reserved to licensed Visual Studio users. The app fetches them
  from Microsoft. `tests/speechRuntimePack.test.mts` fails if a pack would carry one.
- `DirectML.dll` stays in the pack: a packed app needed it on onnxruntime 1.20.1; not measured again on 1.31
  (`scripts/community/voicePackLib.mts`).
- On a player's PC: `<userData>/speech/runtime/<pack name without .zip>/`, complete when `voice-runtime.json` is there. Other folders under
  `speech/runtime/` are deleted on the next install.

## Never "Latest"

The updater reads `https://github.com/kaltinril/everquest-companion/releases/latest/download/`. A voice release marked latest would make every
install look for `test.yml` in it and stop updating. So create every voice release with both `--prerelease` and `--latest=false`, and never promote
one.

- `tests/speechRuntimePack.test.mts` fails if a workflow gains a tag trigger a voice tag would match.
- **Create a voice tag only on a `main_community` commit from 2026-12-15 on** (or at least f2dc011d0). A tag starts the workflows of the commit it
  points at, and an older commit's `build.yml` would run the original's release job.

## Rebuild and publish (when onnxruntime-node or phonemizer changes)

1. Bump the exact version in package.json (devDependencies), `npm ci`, and set `VOICE_RUNTIME_VERSIONS` in pinned.ts to match (the script refuses a
   mismatch).
2. `npm run voice:pack`. It writes `.voice-pack/out/<name>` (gitignored), prints the file list, size and sha256, and says whether that matches
   `VOICE_RUNTIME_PACK`. The same node_modules give the same sha256. On a new version, paste the printed sha256 and bytes into
   `VOICE_RUNTIME_PACK`.
3. Prove it before publishing:
   - Serve the pack and the model locally and run `provisionKokoro` with the URLs pointed there.
   - Synthesize through the built worker, copied to a folder with no node_modules above it, under Electron's node (`ELECTRON_RUN_AS_NODE=1`). Copy
     `out/main/chunks` beside it: the worker requires a shared chunk.
   - Run the VC++ step too: `provisionVcRuntime` with the payload URL at a local copy of the pinned vsix and `systemDir` at an empty folder, so
     the PC counts as lacking the runtime.
   - Good: the five DLLs lie beside the unpacked binding, `process.report` sharedObjects shows `onnxruntime_binding.node`, `onnxruntime.dll` and
     all five loaded from that folder, and a wav is written.
   - Then a packaged build: `npm run dist` in the main clone (RULES.md 16), and the natural voice from a clean userData, and from one that has
     only the model.
4. Merge the pin change first. Then **the owner publishes, never an agent**, from the main clone. The script prints this command with the current
   names and sha256:

```sh
gh release create voice-runtime-ort1.31.1-ph1.2.1 --repo kaltinril/everquest-companion --target main_community \
  --prerelease --latest=false \
  --title "Voice runtime pack (onnxruntime-node 1.31.1, phonemizer 1.2.1)" \
  --notes "Downloaded by the app when a player turns on the natural voice. Not an app release. sha256 9eb31312f95a213c3fa78c3dbe6f2a3a57cd6516e02aa755d3b3e2d3ddc5f000" \
  .voice-pack/out/voice-runtime-ort1.31.1-ph1.2.1-win-x64.zip
```

**Old pack releases stay published:** installs of older app versions still download them.

## The Kokoro mirror (again only if the model is re-pinned)

`npm run voice:pack -- --model` downloads both files from upstream into `.voice-pack/model/`, checks them against the pins, and prints:

```sh
gh release create voice-model-v1.0 --repo kaltinril/everquest-companion --target main_community \
  --prerelease --latest=false \
  --title "Voice model (Kokoro-82M v1.0 int8, mirror)" \
  --notes "Byte-identical mirror of thewh1teagle/kokoro-onnx model-files-v1.0 (Apache-2.0 model, MIT kokoro-onnx). Downloaded by the app when a player turns on the natural voice. Not an app release." \
  .voice-pack/model/kokoro-v1.0.int8.onnx \
  .voice-pack/model/voices-v1.0.bin
```

## How the app behaves

- **A new player** sees one Download button, sized for the model, voices and pack. The pack comes last, then the Visual C++ step, only when the PC
  lacks the five DLLs: from the userData cache when it has them, else from Microsoft's pinned vsix. They are placed beside the pack's
  binding. A new pack version gets them again from the cache, without a request.
- **A player with the model but no pack** (downloaded before 2026-11-27) gets the pack without a click, once per session, as soon as the natural
  voice is asked for (`autoFetchRuntime`; never in e2e). Meanwhile a Windows voice speaks. A failure shows in the panel and its button
  retries.
