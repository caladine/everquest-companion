// The map-file WRITER, parseMap.ts's other half: what one `<zone>[_N].txt` holds, as text. Pure.
//
// The two record shapes are the game's own. Its client (eqgame.exe, read 2026-12-27) saves a map with
//   L %0.4f, %0.4f, %0.4f,  %0.4f, %0.4f, %0.4f,  %d, %d, %d
//   P %0.4f, %0.4f, %0.4f,  %d, %d, %d,  %d,  %s
// and reads one back with the same fields, so a file written here is one the game could have saved itself.
// The format, the layers, how to add a line, a label or a kind of mark: docs/community/agent/MAP_FILES.md.

import type { MapPoint } from '../../shared/maps'
import type { MapRawLines } from './parseMap'

/** A label longer than this is cut. The longest in the packs EQ Legends loads today is 101 characters (2026-12-27). */
export const LABEL_MAX = 80

/**
 * Plain words in a map label's letters, whole: spaces are underscores, and only printable ASCII without a comma gets through. A comma
 * separates the record's fields and a line break ends it, so neither may come from a name.
 */
export function mapWords(words: string): string {
  return words
    .normalize('NFKD')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,/g, ' ')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .replace(/[\s_]+/g, '_')
}

export const mapLabel = (words: string): string => mapWords(words).slice(0, LABEL_MAX)

const at = (n: number): string => n.toFixed(4)

/** One map file: its lines, then its points. '' for neither: an empty file is a valid empty layer. */
export function formatMap(lines: MapRawLines, points: readonly Omit<MapPoint, 'layer' | 'display'>[]): string {
  const out: string[] = []
  const { coords: c, rgb } = lines
  for (let i = 0; i < lines.count; i += 1) {
    const [p, q] = [i * 6, i * 3]
    out.push(`L ${at(c[p])}, ${at(c[p + 1])}, ${at(c[p + 2])},  ${at(c[p + 3])}, ${at(c[p + 4])}, ${at(c[p + 5])},  ${String(rgb[q])}, ${String(rgb[q + 1])}, ${String(rgb[q + 2])}`)
  }
  for (const p of points) {
    out.push(`P ${at(p.x)}, ${at(p.y)}, ${at(p.z)},  ${String(p.r)}, ${String(p.g)}, ${String(p.b)},  ${String(p.size)},  ${p.label}`)
  }
  return out.length === 0 ? '' : `${out.join('\r\n')}\r\n`
}
