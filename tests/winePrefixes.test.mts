// winePrefixes.test.mts — discovery off Windows finds the game inside a Wine prefix (Linux and Mac
// plan, section 2), on fake prefix trees: a home folder made of a set of folder paths.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  prefixSubpath,
  steamLibraryPaths,
  winePrefixCandidates,
  winePrefixRoots,
  type WinePrefixProbes
} from '../src/main/log/winePrefixes'
import { DAYBREAK_SUBPATHS, discoverEqRoot } from '../src/main/log/discovery'

const HOME = '/home/pat'
const GAME = 'drive_c/users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'

/** Probes over a fake tree: `dirs` are the folders that exist (every parent implied). */
function fakeTree(
  dirs: string[],
  opts: { platform?: NodeJS.Platform; env?: Record<string, string>; files?: Record<string, string> } = {}
): WinePrefixProbes {
  const all = new Set<string>()
  for (const dir of dirs) {
    const parts = dir.split('/')
    for (let i = 2; i <= parts.length; i++) all.add(parts.slice(0, i).join('/'))
  }
  return {
    home: HOME,
    platform: opts.platform ?? 'linux',
    env: opts.env ?? {},
    readText: (path) => opts.files?.[path] ?? null,
    listDirs: (dir) =>
      [...all]
        .filter((path) => path.startsWith(`${dir}/`) && !path.slice(dir.length + 1).includes('/'))
        .map((path) => path.slice(dir.length + 1))
  }
}

/** Discovery over the fake tree, with the game's logs in `logsAt` (a root). */
function discover(probes: WinePrefixProbes, logsAt: string): string | null {
  return discoverEqRoot({
    hasLogs: (root) => root === logsAt,
    extraCandidates: () => winePrefixCandidates(probes, DAYBREAK_SUBPATHS),
    fixedDrives: () => []
  })
}

test('a Windows sub-path reads with `/` and Wine`s lower-case users folder', () => {
  assert.equal(
    prefixSubpath('Users\\Public\\Daybreak Game Company\\Installed Games\\EverQuest Legends'),
    'users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'
  )
  assert.equal(
    prefixSubpath('Program Files (x86)\\Daybreak Game Company\\Installed Games\\EverQuest Legends'),
    'Program Files (x86)/Daybreak Game Company/Installed Games/EverQuest Legends'
  )
})

test('Windows has no prefixes: the registry and the drive sweep find the game there', () => {
  const probes = fakeTree([`${HOME}/.wine/${GAME}`], { platform: 'win32' })
  assert.deepEqual(winePrefixRoots(probes), [])
  assert.deepEqual(winePrefixCandidates(probes, DAYBREAK_SUBPATHS), [])
})

test('each Linux launcher`s prefix is found, one level deep', () => {
  const cases: [string, string][] = [
    ['plain Wine', `${HOME}/.wine`],
    ['the eqlwiki guide`s prefix', `${HOME}/wine/EverQuest-Legends`],
    ['Steam / Proton', `${HOME}/.local/share/Steam/steamapps/compatdata/3912345678/pfx`],
    ['Steam through ~/.steam', `${HOME}/.steam/steam/steamapps/compatdata/42/pfx`],
    ['Flatpak Steam', `${HOME}/.var/app/com.valvesoftware.Steam/.local/share/Steam/steamapps/compatdata/7/pfx`],
    ['Bottles', `${HOME}/.local/share/bottles/bottles/EQL`],
    ['Flatpak Bottles', `${HOME}/.var/app/com.usebottles.bottles/data/bottles/bottles/EQL`],
    ['Heroic', `${HOME}/Games/Heroic/Prefixes/EverQuest Legends`],
    ['Heroic`s default folder', `${HOME}/Games/Heroic/Prefixes/default/EverQuest Legends`],
    ['Lutris', `${HOME}/Games/everquest-legends`]
  ]
  for (const [route, prefix] of cases) {
    const root = `${prefix}/${GAME}`
    // Some other prefixes beside it, without the game.
    const probes = fakeTree([root, `${HOME}/.local/share/Steam/steamapps/compatdata/1/pfx/drive_c`, `${HOME}/Games/other`])
    assert.equal(discover(probes, root), root, route)
  }
})

test('WINEPREFIX and STEAM_COMPAT_DATA_PATH come first', () => {
  const probes = fakeTree([`${HOME}/.wine`], {
    env: { WINEPREFIX: '/data/eql', STEAM_COMPAT_DATA_PATH: '/data/steam/compatdata/9/' }
  })
  const roots = winePrefixRoots(probes)
  assert.deepEqual(roots.slice(0, 3), ['/data/eql', '/data/steam/compatdata/9/pfx', `${HOME}/.wine`])
})

test('XDG_DATA_HOME moves Steam and Bottles', () => {
  const root = `/xdg/bottles/bottles/EQL/${GAME}`
  const probes = fakeTree([root], { env: { XDG_DATA_HOME: '/xdg' } })
  assert.equal(discover(probes, root), root)
})

test('a game in Program Files inside a prefix is found too', () => {
  const root = `${HOME}/.wine/drive_c/Program Files (x86)/Daybreak Game Company/Installed Games/EverQuest Legends`
  assert.equal(discover(fakeTree([root]), root), root)
})

test('no prefix, no candidate; a prefix is listed once', () => {
  const empty = fakeTree([])
  // Only the fixed ~/.wine guess, whose folder does not exist (hasLogs then answers false).
  assert.deepEqual(winePrefixRoots(empty), [`${HOME}/.wine`])
  assert.equal(discover(empty, '/nowhere'), null)
  const twice = fakeTree([`${HOME}/.wine`], { env: { WINEPREFIX: `${HOME}/.wine` } })
  assert.deepEqual(winePrefixRoots(twice), [`${HOME}/.wine`])
})

test('a Mac looks in CrossOver`s and Whisky`s bottles, not the Linux folders', () => {
  const crossover = `${HOME}/Library/Application Support/CrossOver/Bottles/EQL/${GAME}`
  const whisky = `${HOME}/Library/Containers/com.isaacmarovitz.Whisky/Bottles/B1/${GAME}`
  assert.equal(discover(fakeTree([crossover], { platform: 'darwin' }), crossover), crossover)
  assert.equal(discover(fakeTree([whisky], { platform: 'darwin' }), whisky), whisky)
  const linuxOnly = `${HOME}/.local/share/bottles/bottles/EQL/${GAME}`
  assert.equal(discover(fakeTree([linuxOnly], { platform: 'darwin' }), linuxOnly), null)
})

const LIBRARIES = `"libraryfolders"
{
	"0"
	{
		"path"		"${HOME}/.local/share/Steam"
		"apps"
		{
			"228980"		"411103520"
		}
	}
	"1"
	{
		"path"		"/run/media/mmcblk0p1/My \\"Games\\""
	}
}`

test('Steam`s library list: every path, escapes undone, app sizes left out; the older form too', () => {
  assert.deepEqual(steamLibraryPaths(LIBRARIES), [`${HOME}/.local/share/Steam`, '/run/media/mmcblk0p1/My "Games"'])
  assert.deepEqual(steamLibraryPaths('"LibraryFolders"\n{\n\t"1"\t\t"/mnt/games"\n}'), ['/mnt/games'])
  assert.deepEqual(steamLibraryPaths('not a list'), [])
})

test('a game in a Steam library on another drive is found, from either copy of the list', () => {
  const sd = '/run/media/mmcblk0p1/My "Games"/steamapps/compatdata/3912345678/pfx'
  for (const dir of ['steamapps', 'config']) {
    const files = { [`${HOME}/.local/share/Steam/${dir}/libraryfolders.vdf`]: LIBRARIES }
    const probes = fakeTree([`${sd}/${GAME}`], { files })
    assert.equal(discover(probes, `${sd}/${GAME}`), `${sd}/${GAME}`, dir)
  }
})
