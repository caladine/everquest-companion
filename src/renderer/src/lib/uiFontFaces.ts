// lib/uiFontFaces.ts — declares the bundled Selawik faces (shared/uiFont.ts says why) in this window,
// and off Windows loads them before the first render, so the column fit (lib/textWidth.ts measures on a
// canvas and keeps each answer) measures in the font the page draws in. MUI-free: the overlay windows
// call it too.

import regularUrl from '../assets/fonts/Selawik-Regular.woff2'
import semiboldUrl from '../assets/fonts/Selawik-Semibold.woff2'
import boldUrl from '../assets/fonts/Selawik-Bold.woff2'
// The OFL licence travels in the build beside the faces (the bundler emits it as an asset).
import licenceUrl from '../assets/fonts/OFL-Selawik.txt?url'
import { UI_FONT_FALLBACK } from '@shared/uiFont'
import { hostPlatform } from './hostPlatform'

/** The faces: Selawik's Regular, Semibold and Bold (400, 600, 700; a 500 asks draw with 400, as
 *  Segoe UI's do on Windows). */
const FACES: readonly { url: string; weight: number }[] = [
  { url: regularUrl, weight: 400 },
  { url: semiboldUrl, weight: 600 },
  { url: boldUrl, weight: 700 }
]

/** The `@font-face` rules for the faces. */
export function uiFontFaceCss(): string {
  return FACES.map(
    ({ url, weight }) =>
      `@font-face{font-family:"${UI_FONT_FALLBACK}";src:url(${url}) format("woff2");font-weight:${String(weight)};font-style:normal;font-display:swap}`
  ).join('')
}

/** Put the rules in this window's head, once. */
export function installUiFontFaces(doc: Document = document): void {
  if (doc.querySelector('style[data-eqc-ui-font]')) return
  const style = doc.createElement('style')
  style.dataset.eqcUiFont = licenceUrl
  style.textContent = uiFontFaceCss()
  doc.head.appendChild(style)
}

/** The longest the first render waits for the faces (they are local files; this is a guard). */
const READY_CAP_MS = 1500

/**
 * Off Windows, a promise that settles once the faces are loaded (or after READY_CAP_MS); on Windows
 * null, so the caller renders at once exactly as before (Segoe UI is always there).
 */
export function uiFontsReady(doc: Document = document): Promise<void> | null {
  if (hostPlatform() === 'windows') return null
  const loads = FACES.map(({ weight }) => doc.fonts.load(`${String(weight)} 14px "${UI_FONT_FALLBACK}"`))
  const cap = new Promise<void>((resolve) => setTimeout(resolve, READY_CAP_MS))
  return Promise.race([Promise.allSettled(loads).then(() => undefined), cap])
}
