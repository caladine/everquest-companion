// screenPixels.ts — the presence watcher speaks physical pixels, Electron speaks DIP. Windows converts a
// whole rectangle; Linux has the point calls only, so there the two corners are converted. A Mac has neither call and
// needs none: its watcher (macWatcher.ts) asks Electron for the pointer, so everything is DIP already.

import { screen, type Rectangle } from 'electron'
import { byCorners } from '../shared/screenCorners'

export function physicalToDip(rect: Rectangle): Rectangle {
  if (process.platform === 'darwin') return rect
  if (process.platform === 'linux') return byCorners(rect, (p) => screen.screenToDipPoint(p))
  return screen.screenToDipRect(null, rect)
}

export function dipToPhysical(rect: Rectangle): Rectangle {
  if (process.platform === 'darwin') return rect
  if (process.platform === 'linux') {
    return byCorners(rect, (p) => screen.dipToScreenPoint({ x: Math.round(p.x), y: Math.round(p.y) }))
  }
  return screen.dipToScreenRect(null, rect)
}
