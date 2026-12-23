// secretBackend.ts — which of the OS's encryption backends really protect a saved secret (main/secretStore.ts
// asks), and what a Linux player without one is told.

/** The Linux backends that protect nothing: Chromium's built-in password, and "not known yet". */
const UNPROTECTED: readonly string[] = ['basic_text', 'unknown']

/** Whether a secret saved here is really protected. `e2e`: test machines have no keyring, and no real secret. */
export function secretsAreSafe(o: { platform: string; available: boolean; backend: string; e2e: boolean }): boolean {
  if (!o.available) return false
  return o.platform !== 'linux' || o.e2e || !UNPROTECTED.includes(o.backend)
}

/** Added on Linux where a card says this computer cannot encrypt a secret. */
export const LINUX_KEYRING_HINT = 'Install or unlock a keyring (GNOME Keyring or KWallet), then start the app again.'
