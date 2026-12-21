// useMapPinsData.ts — what the Map pins overlay needs from outside its window: the zone's map
// (the same call and pack choice as the Maps tab), the slim placed-mob catalog from main, and the
// Achievements areas the main window writes (shared/slayerOverlay.ts).

import { useEffect, useState } from 'react'
import type { MapData } from '@shared/maps'
import type { MobEntry } from '@shared/types'
import { SLAYER_OVERLAY_KEY, parseSlayerOverlay, type SlayerOverlayPayload } from '@shared/slayerOverlay'
import { CRAWL_KEY } from '@shared/crawlMode'
import { PACK_PREFS_KEY, loadPackPrefs } from '../features/maps/useMapData'
import { heldMapFor, mapLoading, type HeldMap } from './mapPinsNote'
import { useSharedStorage } from './useSharedStorage'

/** The slim placed-mob catalog from main, once; an empty list until it lands. */
export function useMobPlaces(): MobEntry[] {
  const [places, setPlaces] = useState<MobEntry[]>([])
  useEffect(() => {
    let live = true
    void window.eqOverlay
      .getMobPlaces()
      .then((p) => {
        if (live) setPlaces(p)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return places
}

function prefsKey(): string {
  try {
    return localStorage.getItem(PACK_PREFS_KEY) ?? ''
  } catch {
    return ''
  }
}

/**
 * The zone's map, refetched when the zone or the Maps tab's pack choice changes. The answer is held
 * with the zone it was asked for (mapPinsNote.ts): the last zone's map is never this zone's.
 */
export function useOverlayMapData(zone: string | null): { data: MapData | null; loading: boolean } {
  const [held, setHeld] = useState<HeldMap | null>(null)
  const [prefsRaw, setPrefsRaw] = useState(prefsKey)
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === PACK_PREFS_KEY || e.key === null) setPrefsRaw(prefsKey())
    }
    window.addEventListener('storage', onStorage)
    // A write between the first read and the line above fired no event here.
    setPrefsRaw(prefsKey())
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  useEffect(() => {
    if (zone == null) return
    let live = true
    const { geometry, labels } = loadPackPrefs()
    void window.eqOverlay
      .getMapData(zone, { ...(geometry == null ? {} : { geometry }), ...(labels == null ? {} : { labels }) })
      .then((res) => {
        if (live) setHeld({ zone, data: res.ok ? res.data : null })
      })
      .catch(() => {
        if (live) setHeld({ zone, data: null })
      })
    return () => {
      live = false
    }
  }, [zone, prefsRaw])
  return { data: heldMapFor(held, zone), loading: mapLoading(held, zone) }
}

/** The Achievements areas the main window last wrote, kept current through `storage` events. */
export function useSlayerOverlay(): SlayerOverlayPayload | null {
  return useSharedStorage(SLAYER_OVERLAY_KEY, parseSlayerOverlay, null)
}

/** The stored Crawl switch: on only when the Maps tab wrote '1'. Module-level, so useSharedStorage subscribes once. */
function parseCrawl(raw: string | null): boolean {
  return raw === '1'
}

/** The Maps tab's Crawl mode switch (shared storage), kept current through `storage` events. */
export function useCrawlSetting(): boolean {
  return useSharedStorage(CRAWL_KEY, parseCrawl, false)
}
