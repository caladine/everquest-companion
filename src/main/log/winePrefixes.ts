// log/winePrefixes.ts — WHERE THE GAME LIVES WHEN THE APP RUNS NATIVELY ON LINUX OR MAC.
//
// EverQuest Legends is a Windows game. On Linux players run it under Wine, Proton (Steam, the Steam
// Deck), Lutris, Bottles or Heroic; on a Mac under CrossOver or Whisky. Each keeps a WINE PREFIX: a
// folder holding a fake `C:` drive (`<prefix>/drive_c`). The game's folder sits inside it at one of
// the Daybreak sub-paths discovery already knows (`DAYBREAK_SUBPATHS`, discovery.ts), with `/` for
// `\`. So off Windows, discovery's "candidate roots" are the prefix roots below × those sub-paths,
// and `discoverEqRoot`'s rule is unchanged: the first root with a `Logs/eqlog_*.txt` wins, inside
// the same time budget (Linux and Mac plan, docs/community/plans/2026-12-22-linux-mac.md, section 2).
//
// GLOBS GO ONE LEVEL DEEP ONLY (`compatdata/*`, `bottles/*`): a listing of one folder each, never a
// walk of the home folder. A folder that is missing or unreadable lists as nothing.
//
// WINE'S USERS FOLDER IS LOWER CASE. A prefix has `drive_c/users/Public`, not `Users` (Wine creates
// it that way, and Linux file names are case-sensitive), so the Windows sub-path's `Users` segment
// is written `users` here. The game's own folders keep the case its installer gave them.
//
// PURE: the home folder, the environment and the folder listing are handed in, so the unit tests run
// on fake prefix trees (tests/winePrefixes.test.mts) and this file never touches the disk itself.

/** What the prefix search needs from the machine. */
export interface WinePrefixProbes {
  /** The user's home folder (`os.homedir()`). */
  home: string
  /** `process.platform`: Mac paths are tried on `darwin` only, Linux paths elsewhere. */
  platform: NodeJS.Platform
  /** The environment (`WINEPREFIX`, `XDG_DATA_HOME`, `STEAM_COMPAT_DATA_PATH`). */
  env: Readonly<Record<string, string | undefined>>
  /** The names of the sub-folders of `dir`, or [] when it is missing or unreadable. */
  listDirs: (dir: string) => string[]
  /** A small text file, or null when it is missing or unreadable. */
  readText: (path: string) => string | null
}

/** `a/b/c` joined with `/`, any trailing slash on a part dropped. */
function joinPosix(...parts: string[]): string {
  return parts
    .filter((part) => part.length > 0)
    .map((part, i) => (i === 0 ? part.replace(/\/+$/, '') : part.replace(/^\/+|\/+$/g, '')))
    .join('/')
}

/** Every sub-folder of `dir`, as full paths, plus `suffix` below each when given. */
function oneLevel(probes: WinePrefixProbes, dir: string, suffix = ''): string[] {
  return probes.listDirs(dir).map((name) => joinPosix(dir, name, suffix))
}

/** The Steam data folders a Linux machine may have (native, the `~/.steam` links, Flatpak). */
function steamRoots(home: string, dataHome: string): string[] {
  return [
    joinPosix(dataHome, 'Steam'),
    joinPosix(home, '.steam/steam'),
    joinPosix(home, '.steam/root'),
    joinPosix(home, '.var/app/com.valvesoftware.Steam/.local/share/Steam')
  ]
}

/** The library folders a `libraryfolders.vdf` names: `"path"  "/mnt/games/SteamLibrary"`, and the older
 *  `"1"  "/mnt/games"` form. Escaped backslashes and quotes are undone. */
export function steamLibraryPaths(vdf: string): string[] {
  const out: string[] = []
  for (const m of vdf.matchAll(/^\s*"(?:path|\d+)"\s+"((?:[^"\\]|\\.)*)"/gim)) {
    const path = m[1].replace(/\\(.)/g, '$1')
    if (path.startsWith('/')) out.push(path)
  }
  return out
}

/** Every Steam library on this machine: the data folders, then the ones Steam lists on other drives
 *  (a second disk, a Steam Deck's SD card). Steam keeps the list in `steamapps/` and in `config/`. */
function steamLibraries(probes: WinePrefixProbes, dataHome: string): string[] {
  const roots = steamRoots(probes.home, dataHome)
  const listed = roots.flatMap((root) =>
    ['steamapps', 'config'].flatMap((dir) =>
      steamLibraryPaths(probes.readText(joinPosix(root, dir, 'libraryfolders.vdf')) ?? '')
    )
  )
  return [...new Set([...roots, ...listed])]
}

/** Linux prefix roots, most specific first: the prefix the player named, then each launcher's. */
function linuxPrefixRoots(probes: WinePrefixProbes): string[] {
  const { home, env } = probes
  const xdg = env.XDG_DATA_HOME?.trim()
  const dataHome = xdg !== undefined && xdg !== '' ? xdg : joinPosix(home, '.local/share')
  const out: string[] = []
  // Named by the environment: plain Wine's WINEPREFIX; a Proton game started from Steam has
  // STEAM_COMPAT_DATA_PATH (the compatdata/<id> folder, the prefix is its `pfx`).
  if (env.WINEPREFIX?.trim()) out.push(env.WINEPREFIX.trim())
  if (env.STEAM_COMPAT_DATA_PATH?.trim()) out.push(joinPosix(env.STEAM_COMPAT_DATA_PATH.trim(), 'pfx'))
  // Plain Wine: the default prefix, and the eqlwiki Linux guide's `~/wine/EverQuest-Legends`.
  out.push(joinPosix(home, '.wine'))
  out.push(...oneLevel(probes, joinPosix(home, 'wine')))
  // Steam / Proton (the game added as a non-Steam game; the Steam Deck): compatdata/<id>/pfx.
  for (const steam of steamLibraries(probes, dataHome)) {
    out.push(...oneLevel(probes, joinPosix(steam, 'steamapps/compatdata'), 'pfx'))
  }
  // Bottles (native and Flatpak).
  out.push(...oneLevel(probes, joinPosix(dataHome, 'bottles/bottles')))
  out.push(...oneLevel(probes, joinPosix(home, '.var/app/com.usebottles.bottles/data/bottles/bottles')))
  // Heroic: its prefixes folder, and the `default/` folder newer versions put each game's in.
  out.push(...oneLevel(probes, joinPosix(home, 'Games/Heroic/Prefixes')))
  out.push(...oneLevel(probes, joinPosix(home, 'Games/Heroic/Prefixes/default')))
  // Lutris: one prefix folder per game under ~/Games.
  out.push(...oneLevel(probes, joinPosix(home, 'Games')))
  return out
}

/** Mac prefix roots: CrossOver's and Whisky's bottles. */
function macPrefixRoots(probes: WinePrefixProbes): string[] {
  const { home, env } = probes
  const out: string[] = []
  if (env.WINEPREFIX?.trim()) out.push(env.WINEPREFIX.trim())
  out.push(...oneLevel(probes, joinPosix(home, 'Library/Application Support/CrossOver/Bottles')))
  out.push(...oneLevel(probes, joinPosix(home, 'Library/Containers/com.isaacmarovitz.Whisky/Bottles')))
  out.push(joinPosix(home, '.wine'))
  return out
}

/** The prefix roots to try on this platform, in order, each once. [] on Windows. */
export function winePrefixRoots(probes: WinePrefixProbes): string[] {
  if (probes.platform === 'win32') return []
  const roots = probes.platform === 'darwin' ? macPrefixRoots(probes) : linuxPrefixRoots(probes)
  return [...new Set(roots)]
}

/** A Windows sub-path below a drive root (`Users\Public\...`) as it sits in a prefix's `drive_c`. */
export function prefixSubpath(windowsSubpath: string): string {
  return windowsSubpath.replace(/\\/g, '/').replace(/^Users\//, 'users/')
}

/** The candidate game roots inside every prefix: each prefix's `drive_c` × each sub-path. */
export function winePrefixCandidates(probes: WinePrefixProbes, windowsSubpaths: readonly string[]): string[] {
  const out: string[] = []
  for (const prefix of winePrefixRoots(probes)) {
    for (const sub of windowsSubpaths) out.push(joinPosix(prefix, 'drive_c', prefixSubpath(sub)))
  }
  return out
}
