// maps/mapsSubView.ts — which of the Maps tab's views it opens on: the one it was left on this session (the view
// unmounts on every tab switch; owner, 2026-12-28: "maps tab doesn't remember which sub tab i was on when i click back
// on maps"), or the one a link asked for. The leveling/levelingSection.ts shape, so a link can name a view before the
// tab is loaded. World is the first view of a session (owner, 2026-12-04: "the map would be the main page they go to,
// and individual ZONE maps would be its own tab that we can 'jump' to"); a link that names a zone asks for 'map'
// (zoneArrival.ts, behind `openMapZone` and `openMapAt`).

export type MapsTab = 'world' | 'map' | 'advice' | 'voidlings' | 'cartographer'

let last: MapsTab = 'world'

export const lastMapsView = (): MapsTab => last

/** Remember a view: the one on screen, or one a link is about to open the tab on. */
export function setLastMapsView(tab: MapsTab): void {
  last = tab
}
