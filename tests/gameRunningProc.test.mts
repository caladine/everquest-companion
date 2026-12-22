// gameRunningProc.test.mts — "is the game running" on Linux, from /proc/<pid>/cmdline
// (src/main/macros/gameRunningProc.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cmdlineIsGame, gameFolderNeedle, isGameRunningProc } from '../src/main/macros/gameRunningProc'

const FOLDER = '/home/pat/Games/eql/drive_c/users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'
const args = (...parts: string[]): string => `${parts.join('\0')}\0`

test('the folder is compared by its part below drive_c', () => {
  assert.equal(gameFolderNeedle(FOLDER), '/users/public/daybreak game company/installed games/everquest legends/')
  assert.equal(gameFolderNeedle('/opt/EQ/'), '/opt/eq/')
})

test('the client is found however Wine names it', () => {
  // Wine's Windows path, Proton's Z: path, a plain Linux path; the name in any case.
  assert.ok(cmdlineIsGame(args('C:\\users\\Public\\Daybreak Game Company\\Installed Games\\EverQuest Legends\\eqgame.exe', 'patchme'), FOLDER))
  assert.ok(cmdlineIsGame(args('Z:\\home\\pat\\eq\\EQGame.exe'), FOLDER))
  assert.ok(cmdlineIsGame(args('/usr/bin/wine64-preloader', '/somewhere/eqgame.exe'), FOLDER))
})

test('the launcher in the game folder counts; other programs do not', () => {
  assert.ok(cmdlineIsGame(args('C:\\users\\Public\\Daybreak Game Company\\Installed Games\\EverQuest Legends\\LaunchPad.exe'), FOLDER))
  assert.equal(cmdlineIsGame(args('/usr/bin/bash', '-c', 'echo eqgame'), FOLDER), false)
  assert.equal(cmdlineIsGame(args('C:\\windows\\system32\\explorer.exe'), FOLDER), false)
  // A Linux program opening a file in the folder is not the game (only an .exe there is).
  assert.equal(cmdlineIsGame(args('/usr/bin/less', `${FOLDER}/Logs/eqlog_Pat_x.txt`), FOLDER), false)
  assert.equal(cmdlineIsGame('', FOLDER), false)
})

test('a process that ends mid-scan is skipped', async () => {
  const proc = {
    listPids: async () => ['1', '2', '3'],
    readCmdline: async (pid: string) => {
      if (pid === '2') throw new Error('ENOENT')
      return pid === '3' ? args('C:\\eq\\eqgame.exe') : args('/sbin/init')
    }
  }
  assert.equal(await isGameRunningProc(FOLDER, proc), true)
})
