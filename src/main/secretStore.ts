// secretStore.ts — the one answer to "can this computer keep a saved secret", for the Bot password
// (dropObs/service.ts, read by wikiEdit/service.ts) and the wiki key (ipc/wikiKey.ts).
//
// ON LINUX "AVAILABLE" IS NOT ENOUGH. With no keyring (GNOME Keyring, KWallet) Chromium still encrypts,
// with a password built into every copy of it, and Electron names that backend `basic_text`: anyone who
// can read the file can read the secret. So there a secret is saved, and read back, only through a real
// keyring. Windows and macOS answer exactly as before.

import { safeStorage } from 'electron'
import { secretsAreSafe } from '../shared/secretBackend'
import { WikiRefusal } from './dropObs/client'
import { PASSWORD_LOCKED } from './dropObs/signInStops'
import { E2E } from './e2e'

export async function secretsAvailable(): Promise<boolean> {
  const available = await safeStorage.isAsyncEncryptionAvailable()
  const backend = process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : ''
  return secretsAreSafe({ platform: process.platform, available, backend, e2e: E2E })
}

/**
 * The saved Bot password, decrypted. A password that is saved but cannot be read here is its own
 * answer (`PASSWORD_LOCKED`), never "none saved": the OS ties a secret to one computer and account, so
 * the app's folder copied from another PC holds one this PC cannot unlock (owner, 2026-12-23).
 */
export async function unlockBotPassword(enc: string): Promise<{ password: string; renew: boolean }> {
  try {
    if (await secretsAvailable()) {
      const out = await safeStorage.decryptStringAsync(Buffer.from(enc, 'base64'))
      return { password: out.result, renew: out.shouldReEncrypt }
    }
  } catch {
    // Said below. The error itself is not kept: nothing about a secret goes to a log.
  }
  throw new WikiRefusal(PASSWORD_LOCKED, 'the saved Bot password cannot be decrypted on this computer')
}
