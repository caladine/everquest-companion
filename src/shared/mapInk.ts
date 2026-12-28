// shared/mapInk.ts — THE COLOURS OF A MAP FOR THE GAME'S DARK MAP WINDOW (Malkil, 2026-12-28: "make dark-mode maps that can be
// exported? The lines on the regular maps don't show up very well in the game's dark mode"). One pure function on a colour, used on
// the game's walls and labels and on our marks alike, by the writer (main/maps/communityPack.ts) and the Cartographer's preview.
//
// The game prints a file's colours as they are, on (16, 16, 16) when dark, and its height filter blends a line on another floor to
// about a sixth of itself: black is then lost whole. So a dark colour is LIFTED, never to one flat floor: a darker colour stays darker
// than a lighter one of its hue, the hue is kept, and a colour that is bright already stays as it is. Grays go highest: they are
// the walls, and most of them are drawn faded. The figures behind the numbers: docs/community/agent/MAP_FILES.md, "Dark maps".

/** Which of the game's map windows a set is made for. */
export type MapLook = 'light' | 'dark'
export const isMapLook = (v: unknown): v is MapLook => v === 'light' || v === 'dark'

export type Ink = readonly [number, number, number]

/** The game's dark map ground, measured in Malkil's picture of 2026-12-28 (423,000 of its 491,000 pixels). */
export const DARK_GROUND: Ink = [16, 16, 16]

const toLinear = (n: number): number => (n <= 10.31475 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4)
const toByte = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))

/** OKLab: lightness and two hue axes as the eye spaces them (Ottosson, 2020). */
function toLab(ink: Ink): Ink {
  const [r, g, b] = ink.map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function toLinearRgb([L, a, b]: Ink): Ink {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}

const inGamut = (ink: Ink): boolean => ink.every((v) => v >= -1e-4 && v <= 1.0001)

/** The colour at this lightness, as strong as it was, or as strong as a screen can show it there. */
function atLightness(L: number, a: number, b: number): Ink {
  let [low, high] = [0, 1]
  if (!inGamut(toLinearRgb([L, a, b]))) {
    for (let i = 0; i < 12; i += 1) {
      const mid = (low + high) / 2
      if (inGamut(toLinearRgb([L, mid * a, mid * b]))) low = mid
      else high = mid
    }
  } else low = 1
  const [r, g, blue] = toLinearRgb([L, low * a, low * b]).map(toByte)
  return [r, g, blue]
}

/** [the lightness black is lifted to, the lightness from which nothing is], for a gray and for a full colour. */
const GRAY_LIFT = [0.7, 1] as const
const FULL_LIFT = [0.5, 0.75] as const
/** The strength at which a colour counts as full. */
const FULL = 0.2

/** A map colour as the dark set has it. */
export function darkInk(ink: Ink): Ink {
  const [L, a, b] = toLab(ink)
  const full = Math.min(1, Math.hypot(a, b) / FULL)
  const [floor, from] = [0, 1].map((i) => GRAY_LIFT[i] + full * (FULL_LIFT[i] - GRAY_LIFT[i]))
  return L >= from ? ink : atLightness(floor + (from - floor) * (L / from), a, b)
}

/** One colour as the set for this look has it. */
export const inkFor = (ink: Ink, look: MapLook): Ink => (look === 'dark' ? darkInk(ink) : ink)

/** A run of colours, [r,g,b] after [r,g,b], as the set for this look has them. A zone has 26,000 lines and at most 14 colours. */
export function inkRun(rgb: number[], look: MapLook): number[] {
  if (look === 'light') return rgb
  const known = new Map<number, Ink>()
  const out: number[] = []
  for (let i = 0; i + 2 < rgb.length; i += 3) {
    const key = rgb[i] * 65536 + rgb[i + 1] * 256 + rgb[i + 2]
    const ink = known.get(key) ?? darkInk([rgb[i], rgb[i + 1], rgb[i + 2]])
    known.set(key, ink)
    out.push(...ink)
  }
  return out
}
