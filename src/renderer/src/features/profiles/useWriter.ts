// useWriter — the loadout dialogs' one write path (LoadoutOverride.tsx, ClassComboEditor.tsx): run a write, close on
// success, surface the main process's own refusal on failure (`failText` when it gives none).

import { useState } from 'react'

export function useWriter(
  onDone: () => void,
  failText: string
): {
  busy: boolean
  error: string | null
  run: (fn: () => Promise<{ ok: boolean; error?: string }>) => void
} {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>): void => {
    setBusy(true)
    void (async () => {
      try {
        const res = await fn()
        if (res.ok) onDone()
        else setError(res.error ?? failText)
      } finally {
        setBusy(false)
      }
    })()
  }
  return { busy, error, run }
}
