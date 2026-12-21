// travelCanUse.ts — the Closest port row's "Can use" switch (owner, 2026-12-16; MapTravelCard.tsx): only the routes the
// character takes now. Off by default so nothing is hidden until asked, remembered in `eq.maps.travel.canUse` (only the
// on state stored). A store of its own, as the sidebar's switches are (zonePlace.tsx), so the Maps "Clear filters"
// (MapsClearFilters.tsx) can put it back from outside the card.

import { onOffStore } from './onOffStore'

export const CAN_USE_KEY = 'eq.maps.travel.canUse'

const canUse = onOffStore(CAN_USE_KEY, false)
export const loadCanUse = canUse.load
export const saveCanUse = canUse.save
/** "Can use", live. */
export const useCanUse = canUse.use
