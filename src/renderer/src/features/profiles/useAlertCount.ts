// profiles/useAlertCount.ts — how many alerts the export carries, live. The Preferences pane's snapshot is read once
// for the window, so it only seeds the number; the alert player's store is refreshed by every alert write and import.

import { useEffect, useState } from 'react'
import { currentDefs, onAlertStoreChange, refreshAlertStore } from '../alerts/player'

export function useAlertCount(seed: number): number {
  const [count, setCount] = useState(seed)
  useEffect(() => {
    const off = onAlertStoreChange(() => setCount(currentDefs().length))
    refreshAlertStore().catch(() => undefined)
    return () => {
      off()
    }
  }, [])
  return count
}
