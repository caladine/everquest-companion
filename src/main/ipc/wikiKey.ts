// ipc/wikiKey.ts — the player's own wiki key (requirements/wiki-traffic.md, 2026-12-23), wired to
// Electron. Thin: every decision, the check of a pasted key included, is in main/wikiKey.ts. Nothing
// here answers with the key.

import { app, ipcMain, safeStorage } from 'electron'
import { join } from 'path'
import { IPC } from '../../shared/ipc'
import type { WikiKeyReply } from '../../shared/wikiKey'
import { logWarn } from '../errorLog'
import { secretsAvailable } from '../secretStore'
import { onePerKey, readForKeyTest } from '../wikiClient'
import { deleteWikiKey, initWikiKey, saveWikiKey, testWikiKey, wikiKeyStatus } from '../wikiKey'
import { sendToMain } from '../windows'

export function registerWikiKeyIpc(): void {
  initWikiKey({
    file: join(app.getPath('userData'), 'wiki-key.json'),
    crypt: {
      available: () => secretsAvailable(),
      encrypt: async (text) => (await safeStorage.encryptStringAsync(text)).toString('base64'),
      decrypt: async (enc) => {
        const out = await safeStorage.decryptStringAsync(Buffer.from(enc, 'base64'))
        return { text: out.result, renew: out.shouldReEncrypt }
      }
    },
    onChange: () => void wikiKeyStatus().then((s) => sendToMain(IPC.onWikiKeyStatus, s)),
    warn: (message) => logWarn(message)
  })
  const oneTest = onePerKey<WikiKeyReply>()
  ipcMain.handle(IPC.wikiKeyStatus, () => wikiKeyStatus())
  ipcMain.handle(IPC.wikiKeySave, (_e, key: unknown) => saveWikiKey(key))
  ipcMain.handle(IPC.wikiKeyDelete, () => deleteWikiKey())
  ipcMain.handle(IPC.wikiKeyTest, () => oneTest('test', () => testWikiKey(readForKeyTest)))
}
