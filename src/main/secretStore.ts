// secretStore.ts — the one answer to "can this computer keep a saved secret", for the Bot password
// (dropObs/service.ts, read by wikiEdit/service.ts) and the wiki key (ipc/wikiKey.ts).
//
// ON LINUX "AVAILABLE" IS NOT ENOUGH. With no keyring (GNOME Keyring, KWallet) Chromium still encrypts,
// with a password built into every copy of it, and Electron names that backend `basic_text`: anyone who
// can read the file can read the secret. So there a secret is saved, and read back, only through a real
// keyring. Windows and macOS answer exactly as before.

import { safeStorage } from 'electron'
import { secretsAreSafe } from '../shared/secretBackend'
import { E2E } from './e2e'

export async function secretsAvailable(): Promise<boolean> {
  const available = await safeStorage.isAsyncEncryptionAvailable()
  const backend = process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : ''
  return secretsAreSafe({ platform: process.platform, available, backend, e2e: E2E })
}
