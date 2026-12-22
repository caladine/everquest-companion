// fontTtf.ts — a TrueType font file read and its glyphs drawn to coverage, for the font reader's
// atlas off Windows (fontAtlas.ts): Liberation Sans, the metric twin of Arial, where there is no GDI
// to draw Arial (Linux and Mac plan, owner question 11). Only what the atlas needs: the tables of a
// plain .ttf (head, hhea, hmtx, maxp, loca, glyf, cmap format 4, OS/2), quadratic outlines flattened
// to lines, and an exact-area scanline fill (the accumulation method of font-rs). No hinting.
//
// ELECTRON-FREE.

interface Pt {
  x: number
  y: number
}

export interface TtfFont {
  unitsPerEm: number
  /** GDI's tmAscent and tmDescent come from these (OS/2 usWinAscent, usWinDescent). */
  winAscent: number
  winDescent: number
  /** The glyph for a character, or undefined when the font has none. */
  glyphOf(ch: string): number | undefined
  advance(gid: number): number
  /** The glyph's contours in font units, y up; composite glyphs flattened into their parts. */
  contours(gid: number): Pt[][]
}

/** Reads a .ttf; throws on anything that is not one. */
export function parseTtf(buf: Buffer): TtfFont {
  const tables = new Map<string, number>()
  const n = buf.readUInt16BE(4)
  for (let i = 0; i < n; i++) {
    const at = 12 + i * 16
    tables.set(buf.toString('latin1', at, at + 4), buf.readUInt32BE(at + 8))
  }
  const table = (tag: string): number => {
    const at = tables.get(tag)
    if (at === undefined) throw new Error(`no ${tag} table`)
    return at
  }
  const head = table('head')
  const unitsPerEm = buf.readUInt16BE(head + 18)
  const longLoca = buf.readInt16BE(head + 50) === 1
  const numHMetrics = buf.readUInt16BE(table('hhea') + 34)
  const numGlyphs = buf.readUInt16BE(table('maxp') + 4)
  const hmtx = table('hmtx')
  const loca = table('loca')
  const glyf = table('glyf')
  const os2 = table('OS/2')

  const cmap = new Map<number, number>()
  const cm = table('cmap')
  for (let i = 0; i < buf.readUInt16BE(cm + 2); i++) {
    const rec = cm + 4 + i * 8
    const platform = buf.readUInt16BE(rec)
    const encoding = buf.readUInt16BE(rec + 2)
    const sub = cm + buf.readUInt32BE(rec + 4)
    if (!((platform === 3 && encoding === 1) || platform === 0) || buf.readUInt16BE(sub) !== 4) continue
    const segs = buf.readUInt16BE(sub + 6) / 2
    const ends = sub + 14
    const starts = ends + segs * 2 + 2
    const deltas = starts + segs * 2
    const offsets = deltas + segs * 2
    for (let s = 0; s < segs; s++) {
      const end = buf.readUInt16BE(ends + s * 2)
      const start = buf.readUInt16BE(starts + s * 2)
      const delta = buf.readInt16BE(deltas + s * 2)
      const ro = buf.readUInt16BE(offsets + s * 2)
      // Printable ASCII is all the atlas asks for.
      for (let c = Math.max(start, 32); c <= Math.min(end, 126); c++) {
        let g: number
        if (ro === 0) g = (c + delta) & 0xffff
        else {
          g = buf.readUInt16BE(offsets + s * 2 + ro + (c - start) * 2)
          if (g !== 0) g = (g + delta) & 0xffff
        }
        if (g !== 0 && !cmap.has(c)) cmap.set(c, g)
      }
    }
    break
  }

  const glyphAt = (gid: number): { at: number; len: number } => {
    const a = longLoca ? buf.readUInt32BE(loca + gid * 4) : buf.readUInt16BE(loca + gid * 2) * 2
    const b = longLoca ? buf.readUInt32BE(loca + gid * 4 + 4) : buf.readUInt16BE(loca + gid * 2 + 2) * 2
    return { at: glyf + a, len: b - a }
  }

  function contours(gid: number, depth = 0): Pt[][] {
    if (gid >= numGlyphs || depth > 8) return []
    const { at, len } = glyphAt(gid)
    if (len === 0) return []
    const nc = buf.readInt16BE(at)
    if (nc < 0) {
      // Composite: each part placed by its offset (and 2x2 transform where given).
      const out: Pt[][] = []
      let p = at + 10
      for (;;) {
        const flags = buf.readUInt16BE(p)
        const part = buf.readUInt16BE(p + 2)
        p += 4
        let dx: number
        let dy: number
        if (flags & 1) {
          dx = buf.readInt16BE(p)
          dy = buf.readInt16BE(p + 2)
          p += 4
        } else {
          dx = buf.readInt8(p)
          dy = buf.readInt8(p + 1)
          p += 2
        }
        let [a, b, c, d] = [1, 0, 0, 1]
        const f2 = (o: number): number => buf.readInt16BE(o) / 16384
        if (flags & 8) {
          a = d = f2(p)
          p += 2
        } else if (flags & 0x40) {
          a = f2(p)
          d = f2(p + 2)
          p += 4
        } else if (flags & 0x80) {
          ;[a, b, c, d] = [f2(p), f2(p + 2), f2(p + 4), f2(p + 6)]
          p += 8
        }
        for (const ct of contours(part, depth + 1)) out.push(ct.map((q) => ({ x: a * q.x + c * q.y + dx, y: b * q.x + d * q.y + dy })))
        if (!(flags & 0x20)) break
      }
      return out
    }
    const endPts: number[] = []
    for (let i = 0; i < nc; i++) endPts.push(buf.readUInt16BE(at + 10 + i * 2))
    const np = nc === 0 ? 0 : endPts[nc - 1] + 1
    let p = at + 10 + nc * 2
    p += 2 + buf.readUInt16BE(p)
    const flags: number[] = []
    while (flags.length < np) {
      const f = buf[p++]
      flags.push(f)
      if (f & 8) for (let r = buf[p++]; r > 0; r--) flags.push(f)
    }
    const coords = (short: number, same: number): number[] => {
      const out: number[] = []
      let v = 0
      for (const f of flags) {
        if (f & short) v += f & same ? buf[p++] : -buf[p++]
        else if (!(f & same)) {
          v += buf.readInt16BE(p)
          p += 2
        }
        out.push(v)
      }
      return out
    }
    const xs = coords(2, 16)
    const ys = coords(4, 32)
    const out: Pt[][] = []
    let first = 0
    for (const end of endPts) {
      const raw = flags.slice(first, end + 1).map((f, i) => ({ x: xs[first + i], y: ys[first + i], on: (f & 1) === 1 }))
      first = end + 1
      if (raw.length === 0) continue
      // Walk from an on-curve point back round to it; with none, from the midpoint of the last and first.
      const s = raw.findIndex((q) => q.on)
      const start = s >= 0 ? raw[s] : { x: (raw[raw.length - 1].x + raw[0].x) / 2, y: (raw[raw.length - 1].y + raw[0].y) / 2, on: true }
      const seq = s >= 0 ? [...raw.slice(s), ...raw.slice(0, s), start] : [start, ...raw, start]
      const pts: Pt[] = [start]
      const flat = (a: Pt, c: Pt, b: Pt): void => {
        const steps = 8
        for (let t = 1; t <= steps; t++) {
          const u = t / steps
          pts.push({ x: (1 - u) * (1 - u) * a.x + 2 * u * (1 - u) * c.x + u * u * b.x, y: (1 - u) * (1 - u) * a.y + 2 * u * (1 - u) * c.y + u * u * b.y })
        }
      }
      let cur: Pt = start
      let ctrl: Pt | null = null
      for (const q of seq.slice(1)) {
        if (q.on) {
          if (ctrl === null) pts.push(q)
          else flat(cur, ctrl, q)
          cur = q
          ctrl = null
        } else if (ctrl === null) ctrl = q
        else {
          const mid = { x: (ctrl.x + q.x) / 2, y: (ctrl.y + q.y) / 2 }
          flat(cur, ctrl, mid)
          cur = mid
          ctrl = q
        }
      }
      out.push(pts)
    }
    return out
  }

  return {
    unitsPerEm,
    winAscent: buf.readUInt16BE(os2 + 74),
    winDescent: buf.readUInt16BE(os2 + 76),
    glyphOf: (ch) => cmap.get(ch.charCodeAt(0)),
    advance: (gid) => buf.readUInt16BE(hmtx + Math.min(gid, numHMetrics - 1) * 4),
    contours: (gid) => contours(gid)
  }
}

/**
 * Coverage 0..1 of closed polygons (pixel units, y down) on a w x h grid: each edge adds its exact
 * signed area to the cells it crosses, and a running sum along each row fills the inside.
 */
export function fillCoverage(polys: readonly Pt[][], w: number, h: number): Float32Array {
  const a = new Float32Array(w * h + 2)
  const line = (p0: Pt, p1: Pt): void => {
    if (p0.y === p1.y) return
    const dir = p0.y < p1.y ? 1 : -1
    const [q0, q1] = p0.y < p1.y ? [p0, p1] : [p1, p0]
    const dxdy = (q1.x - q0.x) / (q1.y - q0.y)
    let x = q0.x
    if (q0.y < 0) x -= q0.y * dxdy
    for (let y = Math.max(0, Math.floor(q0.y)); y < Math.min(h, Math.ceil(q1.y)); y++) {
      const row = y * w
      const dy = Math.min(y + 1, q1.y) - Math.max(y, q0.y)
      const xn = x + dxdy * dy
      const d = dy * dir
      const x0 = Math.max(0, Math.min(x, xn))
      const x1 = Math.max(0, Math.max(x, xn))
      const x0f = Math.floor(x0)
      const x0i = x0f
      const x1i = Math.ceil(x1)
      if (x1i <= x0i + 1) {
        const xm = 0.5 * (x + xn) - x0f
        a[row + x0i] += d - d * xm
        a[row + x0i + 1] += d * xm
      } else {
        const s = 1 / (x1 - x0)
        const fr0 = x0 - x0f
        const a0 = 0.5 * s * (1 - fr0) * (1 - fr0)
        const fr1 = x1 - x1i + 1
        const am = 0.5 * s * fr1 * fr1
        a[row + x0i] += d * a0
        if (x1i === x0i + 2) a[row + x0i + 1] += d * (1 - a0 - am)
        else {
          const a1 = s * (1.5 - fr0)
          a[row + x0i + 1] += d * (a1 - a0)
          for (let xi = x0i + 2; xi < x1i - 1; xi++) a[row + xi] += d * s
          const a2 = a1 + (x1i - x0i - 3) * s
          a[row + x1i - 1] += d * (1 - a2 - am)
        }
        a[row + x1i] += d * am
      }
      x = xn
    }
  }
  for (const poly of polys) for (let i = 0; i < poly.length; i++) line(poly[i], poly[(i + 1) % poly.length])
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    let acc = 0
    for (let x = 0; x < w; x++) {
      acc += a[y * w + x]
      out[y * w + x] = Math.min(1, Math.abs(acc))
    }
  }
  return out
}
