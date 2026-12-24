// screenCorners.ts — a rectangle converted point by point, for a platform with no rectangle conversion
// (main/screenPixels.ts, on Linux).

interface Point {
  x: number
  y: number
}
interface Rect extends Point {
  width: number
  height: number
}

/** The rectangle between two corners, each converted by `at`. */
export function byCorners(rect: Rect, at: (p: Point) => Point): Rect {
  const from = at({ x: rect.x, y: rect.y })
  const to = at({ x: rect.x + rect.width, y: rect.y + rect.height })
  return { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y }
}
