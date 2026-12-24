// useWikiKeyStatus — the state of the player's own wiki key (shared/wikiKey.ts), kept current by main's
// push. Null until main has answered.

import { useEffect, useState } from 'react'
import type { WikiKeyStatus } from '@shared/wikiKey'

export function useWikiKeyStatus(): WikiKeyStatus | null {
  const [status, setStatus] = useState<WikiKeyStatus | null>(null)
  useEffect(() => {
    let alive = true
    const off = window.eq.onWikiKeyStatus(setStatus)
    void window.eq
      .wikiKeyStatus()
      .then((s) => {
        if (alive) setStatus(s)
      })
      .catch(() => undefined)
    return () => {
      alive = false
      off()
    }
  }, [])
  return status
}
