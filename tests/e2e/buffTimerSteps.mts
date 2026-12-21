// buffTimerSteps — reading a TIMER OVERLAY's rows out of the DOM, and setting its arrangement.
//
// Its own module for the reason `combatSteps.mts` and `overlayScopeSteps.mts` are: the spec that
// uses it is at the repo's 400-code-line factoring ceiling, and a reader with two arrangements to
// cope with is exactly the kind of thing that belongs beside the other readers rather than inside
// the narrative of a spec.
//
// TWO ARRANGEMENTS, ONE READER (JOS-140). The debuffs window opens FLAT — one list sorted soonest
// to expire, with the enemy as a chip ON the row — and can be switched to per-target BLOCKS, where
// the enemy is a heading above a group of rows. `targets()` answers "which enemy" from either, so
// a spec's claim about what the user can see does not have to restate the arrangement it is in.

import type { Page } from 'playwright-core'
import { check, note } from './appHarness.mjs'

export interface TimerRow {
  name: string
  time: string
  mode: string
  /** The enemy this row is on, whichever arrangement it is drawn in. Empty for a self row. */
  target: string
}

/**
 * The rows currently on the overlay: name + the time column + the mode + the enemy.
 *
 * THE NAME AND THE TARGET ARE READ FROM ATTRIBUTES, not from rendered text, and that is not a
 * shortcut: the name SPAN also carries the ~ family mark, an xN count chip and a caster chip, and
 * the target is a chip on the row in one arrangement and a block heading in the other. The bar
 * publishes both as `data-spell` / `data-target`, so this reader asks the model's answer.
 *
 * NO NAMED FUNCTIONS INSIDE `evaluate`. tsx compiles a named arrow into an esbuild `__name(...)`
 * call, which does not exist in the page — measured here: the first version of this reader threw
 * `ReferenceError: __name is not defined` from inside Playwright's evaluate wrapper.
 */
export async function timerRows(overlay: Page): Promise<TimerRow[]> {
  return overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="buff-timer-row"]')].map((el) => ({
      name: el.getAttribute('data-spell') ?? '',
      time: (el.querySelector('[data-testid="buff-timer-time"]')?.textContent ?? '').trim(),
      mode: el.getAttribute('data-timer-mode') ?? '',
      target: el.getAttribute('data-target') ?? ''
    }))
  )
}

/**
 * The block headings currently on the overlay — one per entity when grouped, and NONE at all in
 * the flat arrangement, where the single block has no heading and its first child is a bar. The
 * filter is what makes "no headings" a readable answer rather than a list of bar text.
 */
export async function timerGroups(overlay: Page): Promise<string[]> {
  return overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="buff-timer-group"]')]
      .map((el) => el.firstElementChild)
      .filter((n) => n !== null && n.getAttribute('data-testid') !== 'buff-timer-row')
      .map((n) => (n?.textContent ?? '').trim())
  )
}

/** Every enemy this window currently names, from the row chips AND the block headings. */
export async function timerTargets(overlay: Page): Promise<string[]> {
  const fromRows = (await timerRows(overlay)).map((r) => r.target).filter((t) => t !== '')
  return [...new Set([...fromRows, ...(await timerGroups(overlay))])]
}

/**
 * Flip a timer window between the flat soonest-first list and per-target blocks.
 *
 * Through the overlay's OWN config bridge — the same `overlay:setConfig` IPC the footer button
 * lands on, carrying the KIND the preload read from its own `?kind=` query. A hidden always-on-top
 * window has no pointer to press that button with.
 */
export async function setTimerGrouping(overlay: Page, grouping: 'none' | 'target'): Promise<void> {
  await overlay.evaluate(
    (g) =>
      (window as unknown as { eqOverlay: { setConfig: (p: unknown) => Promise<unknown> } }).eqOverlay.setConfig({
        grouping: g
      }),
    grouping
  )
}

/**
 * Show or hide the buffs that never expire (JOS-215) — the footer's `perm` chip, through the same
 * `overlay:setConfig` IPC it lands on, for the same reason `setTimerGrouping` above does: a hidden
 * always-on-top window has no pointer to press a button with.
 */
export async function setShowPermanent(overlay: Page, show: boolean): Promise<void> {
  await overlay.evaluate(
    (v) =>
      (window as unknown as { eqOverlay: { setConfig: (p: unknown) => Promise<unknown> } }).eqOverlay.setConfig({
        showPermanent: v
      }),
    show
  )
}

/**
 * THE GEM ICON AT THE HEAD OF EVERY ROW (owner, 2026-12-21, "spell icons on the buff overlay"): the
 * icon, or the empty box of the same size for a name with none, comes first on each row's top line,
 * and every top line is the same height either way. Also notes the size and time of the overlay's one
 * spell icon table pull (`spells:iconTable`), which is where the icon ids come from.
 */
export async function stepRowIcons(overlay: Page): Promise<void> {
  const read = await overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="buff-timer-row"]')].map((el) => {
      const line = el.firstElementChild
      const head = line?.firstElementChild
      return {
        name: el.getAttribute('data-spell') ?? '',
        head: head?.getAttribute('data-testid') ?? '',
        w: head?.getBoundingClientRect().width ?? 0,
        lineH: Math.round(line?.getBoundingClientRect().height ?? 0)
      }
    })
  )
  check('every buff bar starts with its gem icon or an empty box of the same size', read.length > 0 && read.every((r) => (r.head === 'gem-icon' || r.head === 'gem-icon-empty') && r.w > 0), JSON.stringify(read))
  check('…and every row is the same height, icon or none', new Set(read.map((r) => r.lineH)).size === 1, JSON.stringify(read))
  const pull = await overlay.evaluate(async () => {
    const t = performance.now()
    const bridge = (window as unknown as { eqOverlay: { getSpellIconTable: () => Promise<{ names: string[]; ids: number[] }> } }).eqOverlay
    const d = await bridge.getSpellIconTable()
    return { bytes: JSON.stringify(d).length, ms: Math.round(performance.now() - t), rows: d.names.length, aligned: d.names.length === d.ids.length }
  })
  check('…and the icon table is two parallel arrays of the same length', pull.aligned, JSON.stringify(pull))
  note(`buff overlay icons: ${String(read.filter((r) => r.head === 'gem-icon').length)} of ${String(read.length)} rows drew an icon; spell icon table ${String(pull.bytes)} bytes of JSON in ${String(pull.ms)} ms (${String(pull.rows)} rows)`)
}
