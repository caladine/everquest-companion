# Deployment size and dependency choices (2026-11-27)

What the install is made of, which ways to shrink it are left or refused, and which dependency updates wait and why. Related:
[areas/app-build.md](../agent/areas/app-build.md) (dependency and bundler traps), [VOICE_PACK.md](../agent/VOICE_PACK.md) (the
speech engine, taken out of the installer since).

## Waiting updates: check these again, not the rest

- **TypeScript 7:** typescript-eslint 8 supports `typescript <6.1`, and TS 7 has no stable JS API.
- **schemars 1:** typify 0.10.2 takes a schemars 0.8 `RootSchema`.
- **Node 26 for dev, CI and `@types/node`:** tests and types stay on the Node that Electron ships (24). Move when Electron moves.
- **vite brings a second rolldown** beside electron-vite's: 25.5 MB of dev `node_modules`, nothing shipped. It goes when
  electron-vite moves.
- Deprecated packages inside others, with no swap in our hands: lodash.isequal (electron-updater), glob 7, inflight, rimraf 2 and
  boolean (electron-builder), whatwg-encoding (cheerio).
- `npm audit` reports 6 moderate, all one minimatch advisory inside electron-builder, which reads only our own globs.
  **Never run `npm audit fix --force`:** it downgrades electron-builder to 25.
- An annotated tag of a GitHub Action must be resolved through `git/tags/<sha>` to get the commit to pin.
- MUI 9 drops a `color` prop that is not in the palette without a word, and the text goes white: put computed colours in `sx`.

## Where the install goes (0.1.57, before the voice pack left)

MB of 1,048,576 bytes; download share is each group packed alone with `7z -mx=7`.

| Part | Disk | Download |
| --- | --- | --- |
| Electron executable | 238.8 | 70.6 |
| Chromium language packs (55) | 48.8 | 7.6 |
| GPU DLLs (dxcompiler 24.6, swiftshader, d3dcompiler, vulkan) | 35.2 | 8.8 |
| Voice alerts (now downloaded on demand; the installer lost 51.4 on disk, about 15.8 of download) | 34.6 | 12.0 |
| Chromium resources (resources.pak, icudtl, licences, ffmpeg) | 34.4 | 18.2 |
| Rust engine | 28.5 | 3.0 |
| Main script and game data | 20.4 | 2.0 |
| OCR (tesseract) | 14.0 | 4.3 |
| Renderer | 12.3 | 2.0 |
| Wiki images | 6.4 | 6.0 |
| Rest | 4.3 | 0.7 |
| Total | 477.7 | installer 149.6 |

Dev tools ship 0 MB. The 0.1.64 installer was 138.3 million bytes; the Wiki guide pages then added 0.9 MB.

**Measure again:** group every file of `release/<v>/win-unpacked`, reading `app.asar` with `@electron/asar` `getRawHeader`.

## Ways to shrink

- Refused by the owner (2026-11-28): `electronLanguages: [en-US]` (48.3 MB on disk, 7.5 of download) and `compression: maximum`.
- Do not remove: the GPU DLLs (Chromium's Dawn path is used on the owner's PC) and `LICENSES.chromium.html`.
- The updater keeps two copies of the installer. The staged one is deleted once that version runs
  (`src/main/updateCacheCleanup.ts`; owner: "only if the install was successful"). `installer.exe` stays, as the base of the next
  partial download.
- Engine LTO: no speed gain and a much slower build ([the fold page](2026-11-06-fold-hot-paths.md)); its effect on size was not
  measured, and the engine is only 3 MB of the download.
- `tesseract.js/docs` is 0.4 MB of nothing.
