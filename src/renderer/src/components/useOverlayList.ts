// useOverlayList.ts: the stars, "favorites only" and the folds of an overlay on/off list (shared/overlayList.ts
// has the rules), read through the localStorage subscription the sidebar's folds use: a star pressed in the
// title bar's menu shows on the Overlays page at once.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { OVERLAY_CATEGORY_ORDER, type OverlayCategory } from '@shared/overlayCategories'
import {
  OVERLAY_FAVORITES_KEY,
  overlayFavoritesOnlyKey,
  overlayFoldsKey,
  readFolds,
  readStoredIds,
  toggledIds,
  type OverlayListPlace
} from '@shared/overlayList'
import { OVERLAY_KINDS, type OverlayKind } from '@shared/types'
import { useBoolPref, useRawPref } from '../features/combat/useCombatPrefs'

export interface OverlayListState {
  favorites: readonly OverlayKind[]
  star: (kind: OverlayKind) => void
  only: boolean
  setOnly: (on: boolean) => void
  folded: readonly OverlayCategory[]
  fold: (category: OverlayCategory) => void
  foldAll: (folded: boolean) => void
  /** Which overlays are locked, or null until main has answered. */
  locks: Record<OverlayKind, boolean> | null
}

/** The locks as main holds them: read once, then main's push, which a press on the overlay itself sends too. */
function useOverlayLocks(): Record<OverlayKind, boolean> | null {
  const [locks, setLocks] = useState<Record<OverlayKind, boolean> | null>(null)
  useEffect(() => {
    let alive = true
    const off = window.eq.onOverlayLocks((m) => {
      alive = false // newer than the read still on its way
      setLocks(m)
    })
    void window.eq.getOverlayLocks().then((m) => {
      if (alive) setLocks(m)
    })
    return () => {
      alive = false
      off()
    }
  }, [])
  return locks
}

export function useOverlayList(place: OverlayListPlace): OverlayListState {
  const [rawStars, setStars] = useRawPref(OVERLAY_FAVORITES_KEY)
  const [only, setOnly] = useBoolPref(overlayFavoritesOnlyKey(place), false)
  const [rawFolds, setFolds] = useRawPref(overlayFoldsKey(place))
  const favorites = useMemo(() => readStoredIds(rawStars, OVERLAY_KINDS), [rawStars])
  const folded = useMemo(() => readFolds(rawFolds), [rawFolds])
  const star = useCallback((kind: OverlayKind) => setStars(toggledIds(favorites, kind)), [favorites, setStars])
  const fold = useCallback((category: OverlayCategory) => setFolds(toggledIds(folded, category)), [folded, setFolds])
  const foldAll = useCallback((on: boolean) => setFolds(on ? JSON.stringify(OVERLAY_CATEGORY_ORDER) : null), [setFolds])
  const locks = useOverlayLocks()
  return { favorites, star, only, setOnly, folded, fold, foldAll, locks }
}
