// pixels.ts — the few image operations the screenshot reader needs, on plain arrays: no image
// library, no Electron, so every step runs under node:test. Ported from the 2026-10-20 prototype
// (plans/BASICALLY_DONE/2026-10-20-screenshot-to-wiki.md).

import { deflateSync } from 'node:zlib'

/** 8-bit RGBA, row-major. */
export interface Rgba {
  w: number
  h: number
  data: Uint8Array
}

/** Float RGB with alpha already applied over black, row-major. */
export interface Rgb {
  w: number
  h: number
  rgb: Float32Array
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export function toRgb(img: Rgba): Rgb {
  const rgb = new Float32Array(img.w * img.h * 3)
  for (let i = 0; i < img.w * img.h; i++) {
    const a = img.data[i * 4 + 3] / 255
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = img.data[i * 4 + c] * a
  }
  return { w: img.w, h: img.h, rgb }
}

/** A pasted picture past this many pixels is refused (a 4K screen is 8.3 MP): the byte cap bounds only the compressed size. */
export const MAX_PICTURE_PIXELS = 16_000_000

/**
 * Chromium's BGRA bitmap to RGBA, by index (the per-pixel `data.set([...])` it replaces took ~300 ms
 * on a 4K screenshot); null past MAX_PICTURE_PIXELS or when the bitmap is short.
 */
export function bgraToRgba(bgra: Uint8Array, w: number, h: number): Rgba | null {
  const n = w * h
  if (n <= 0 || n > MAX_PICTURE_PIXELS || bgra.length < n * 4) return null
  const data = new Uint8Array(n * 4)
  for (let i = 0; i < n * 4; i += 4) {
    data[i] = bgra[i + 2]
    data[i + 1] = bgra[i + 1]
    data[i + 2] = bgra[i]
    data[i + 3] = bgra[i + 3]
  }
  return { w, h, data }
}

/**
 * Blank or near one colour (owner, 2026-10-21: a mob picture that shows nothing is refused): the
 * brightness of up to ~4,000 evenly spread pixels varies by less than 5 levels (standard deviation).
 */
export function isNearSolid(img: Rgba): boolean {
  const step = Math.max(1, Math.floor(Math.sqrt((img.w * img.h) / 4000)))
  let n = 0
  let sum = 0
  let sq = 0
  for (let y = 0; y < img.h; y += step) {
    for (let x = 0; x < img.w; x += step) {
      const p = (y * img.w + x) * 4
      const v = 0.299 * img.data[p] + 0.587 * img.data[p + 1] + 0.114 * img.data[p + 2]
      n++
      sum += v
      sq += v * v
    }
  }
  return n === 0 || Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)) < 5
}

/** A box clipped to the image; null when nothing of it is inside. */
export function clipBox(b: Box, w: number, h: number): Box | null {
  const x0 = Math.max(0, Math.round(b.x))
  const y0 = Math.max(0, Math.round(b.y))
  const x1 = Math.min(w, Math.round(b.x + b.w))
  const y1 = Math.min(h, Math.round(b.y + b.h))
  return x1 - x0 < 4 || y1 - y0 < 4 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

export function cropRgba(img: Rgba, b: Box): Rgba {
  const data = new Uint8Array(b.w * b.h * 4)
  for (let r = 0; r < b.h; r++) data.set(img.data.subarray(((b.y + r) * img.w + b.x) * 4, ((b.y + r) * img.w + b.x + b.w) * 4), r * b.w * 4)
  return { w: b.w, h: b.h, data }
}

/** One output pixel of an area-averaging resample: the weighted mean of the source cells `cell` covers. */
function areaMean(src: { rgb: Float32Array; w: number }, cell: Box, out: Float32Array, d: number): void {
  const acc = [0, 0, 0, 0]
  for (let yy = Math.floor(cell.y); yy < Math.ceil(cell.y + cell.h); yy++) {
    const wy = Math.min(cell.y + cell.h, yy + 1) - Math.max(cell.y, yy)
    for (let xx = Math.floor(cell.x); xx < Math.ceil(cell.x + cell.w); xx++) {
      const wgt = (Math.min(cell.x + cell.w, xx + 1) - Math.max(cell.x, xx)) * wy
      const p = (yy * src.w + xx) * 3
      if (wgt <= 0 || p < 0 || p >= src.rgb.length) continue
      for (let c = 0; c < 3; c++) acc[c] += src.rgb[p + c] * wgt
      acc[3] += wgt
    }
  }
  for (let c = 0; c < 3; c++) out[d + c] = acc[3] > 0 ? acc[c] / acc[3] : 0
}

/** Area-averaging resize of the region `b` of an RGB buffer (`w` wide) to `size`; works both ways. */
export function resizeRgb(src: { rgb: Float32Array; w: number }, b: Box, size: { w: number; h: number }): Float32Array {
  const out = new Float32Array(size.w * size.h * 3)
  const fx = b.w / size.w
  const fy = b.h / size.h
  for (let y = 0; y < size.h; y++) {
    for (let x = 0; x < size.w; x++) areaMean(src, { x: b.x + x * fx, y: b.y + y * fy, w: fx, h: fy }, out, (y * size.w + x) * 3)
  }
  return out
}

/** The box of pixels brighter than T in any channel (near-black is background); null when none. */
export function contentBox(rgb: Float32Array, w: number, h: number, T = 48): Box | null {
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 3
      if (Math.max(rgb[p], rgb[p + 1], rgb[p + 2]) <= T) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/**
 * The picture OCR reads best (measured on the prototype's synthetic windows): scaled up `k` times
 * with bilinear smoothing, then each pixel's brightest channel inverted, so light text of any
 * colour on a dark window becomes dark text on light grey. No threshold: a hard one cost ~17 points.
 */
export function ocrGray(img: Rgba, k: number): { w: number; h: number; gray: Uint8Array } {
  const W = img.w * k
  const H = img.h * k
  const gray = new Uint8Array(W * H)
  const at = (x: number, y: number): number => {
    const p = (Math.min(img.h - 1, Math.max(0, y)) * img.w + Math.min(img.w - 1, Math.max(0, x))) * 4
    return Math.max(img.data[p], img.data[p + 1], img.data[p + 2])
  }
  for (let y = 0; y < H; y++) {
    const sy = (y + 0.5) / k - 0.5
    const y0 = Math.floor(sy)
    const fy = sy - y0
    for (let x = 0; x < W; x++) {
      const sx = (x + 0.5) / k - 0.5
      const x0 = Math.floor(sx)
      const fx = sx - x0
      const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
      const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
      gray[y * W + x] = 255 - Math.round(top * (1 - fy) + bottom * fy)
    }
  }
  return { w: W, h: H, gray }
}

/** A flat bar behind a line of text: a list's selected row. `rgb` is its own colour. */
interface Bar {
  box: Box
  rgb: readonly [number, number, number]
}

/** A bar's brightest channel: over the dark skin, under the text (the game's selected row is 128, its text 170 and up). */
const BAR_MIN = 60
const BAR_MAX = 200
/** Pixels this near the bar's colour are the bar. */
const BAR_SLACK = 4
/** The unbroken stretch of one colour that starts a bar, in pixels: the padding over its text (about 570 at 1x). Not a share
 *  of the picture's width: the window may be a small part of a whole screen. */
const BAR_WIDTH = 200
/** A row still in the bar shows its colour over this much of it, whatever text and icon cover the rest. */
const BAR_SHOWN = 0.2
/** Shorter than a line of text at 1x is a rule or a frame, not a row. */
const BAR_ROWS = 10
/** The bar's blurred edge on a magnified picture. */
const BAR_EDGE = 2

const nearRgb = (d: Uint8Array, p: number, q: readonly [number, number, number]): boolean =>
  Math.abs(d[p] - q[0]) <= BAR_SLACK && Math.abs(d[p + 1] - q[1]) <= BAR_SLACK && Math.abs(d[p + 2] - q[2]) <= BAR_SLACK

/** The longest stretch of one bar colour on row `y`, as a one-row bar; null when none is wide enough. */
function flatRun(img: Rgba, y: number): Bar | null {
  const { w, data } = img
  let best: Bar | null = null
  let x = 0
  while (x < w) {
    const p = (y * w + x) * 4
    const rgb = [data[p], data[p + 1], data[p + 2]] as const
    let end = x + 1
    while (end < w && nearRgb(data, (y * w + end) * 4, rgb)) end++
    const lit = Math.max(...rgb)
    if (lit >= BAR_MIN && lit <= BAR_MAX && end - x >= BAR_WIDTH && end - x > (best?.box.w ?? 0)) best = { box: { x, y, w: end - x, h: 1 }, rgb }
    x = end
  }
  return best
}

function showsBar(img: Rgba, y: number, { box, rgb }: Bar): boolean {
  let n = 0
  for (let x = box.x; x < box.x + box.w; x++) if (nearRgb(img.data, (y * img.w + x) * 4, rgb)) n++
  return n >= box.w * BAR_SHOWN
}

function bars(img: Rgba): Bar[] {
  const out: Bar[] = []
  let y = 0
  while (y < img.h) {
    const bar = flatRun(img, y)
    let end = y + 1
    while (bar !== null && end < img.h && showsBar(img, end, bar)) end++
    if (bar !== null && end - y >= BAR_ROWS) out.push({ ...bar, box: { ...bar.box, h: end - y } })
    y = bar !== null && end - y >= BAR_ROWS ? end : y + 1
  }
  return out
}

/** One bar's pixels of `img` written to `data`: its colour to black, what is brighter stretched to full contrast. */
function levelBar(img: Rgba, { box, rgb }: Bar, data: Uint8Array): void {
  const x0 = Math.max(0, box.x - BAR_EDGE)
  const x1 = Math.min(img.w, box.x + box.w + BAR_EDGE)
  const y1 = Math.min(img.h, box.y + box.h + BAR_EDGE)
  for (let y = Math.max(0, box.y - BAR_EDGE); y < y1; y++) {
    for (let p = (y * img.w + x0) * 4; p < (y * img.w + x1) * 4; p += 4) {
      for (let c = 0; c < 3; c++) data[p + c] = Math.round((Math.max(0, img.data[p + c] - rgb[c]) * 255) / (255 - rgb[c]))
    }
  }
}

/**
 * The picture with each selected row's bar taken down to black and its text stretched back to full contrast, so the row
 * reads as its neighbours do (Malkil, 2026-12-28: tesseract read `Money (15010p) ... x158` on the grey bar as
 * `@orer rs) 10 konvosmOnczr`). The same picture back when it has no bar.
 */
export function levelBars(img: Rgba): Rgba {
  const found = bars(img)
  if (found.length === 0) return img
  const data = new Uint8Array(img.data)
  for (const bar of found) levelBar(img, bar, data)
  return { w: img.w, h: img.h, data }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** An 8-bit grayscale picture as a PNG file (Node's zlib, no codec of ours): what tesseract.js decodes fastest. */
export function grayPng(w: number, h: number, gray: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 0, 0, 0, 0], 8)
  const raw = Buffer.alloc((w + 1) * h)
  for (let y = 0; y < h; y++) raw.set(gray.subarray(y * w, (y + 1) * w), y * (w + 1) + 1)
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw, { level: 1 })), pngChunk('IEND', Buffer.alloc(0))])
}
