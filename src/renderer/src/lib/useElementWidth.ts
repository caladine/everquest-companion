// lib/useElementWidth.ts — an element's inner width, kept current as the window or the drawer changes it. One hook
// for every reader (the quest graph's What to do, the Gear table's spare room), moved here from
// features/quests/questGraphHooks.ts (2026-12-16).

import { type RefObject, useLayoutEffect, useState } from 'react'

/** An element's inner width, kept current as the window or the drawer changes it (0 until measured). */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    return el === null ? undefined : watchWidth(el, () => setWidth(el.clientWidth))
  }, [ref])
  return width
}

/** Calls `read` now and whenever the element's size changes; answers the way to stop. */
function watchWidth(el: HTMLElement, read: () => void): () => void {
  read()
  if (typeof ResizeObserver === 'undefined') return () => undefined
  let frame = 0
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(read)
  })
  ro.observe(el)
  return () => {
    ro.disconnect()
    cancelAnimationFrame(frame)
  }
}

/** The box an element scrolls sideways in: a table's panel. */
export function sideScrollBox(el: HTMLElement): HTMLElement | null {
  for (let box = el.parentElement; box !== null; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowX)) return box
  }
  return null
}

/** The room a box gives its content: its inner width less its padding, the scrollbar not counted. */
function contentRoom(box: HTMLElement): number {
  const style = getComputedStyle(box)
  return box.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
}

/**
 * The visible width of the panel a table scrolls sideways in, kept current (0 until measured), and the ref that goes on
 * the `<Table>`: the table finds its own panel, so no table has to hand one over.
 */
export function usePanelWidth(): { pane: number; tableRef: (table: HTMLTableElement | null) => void } {
  const [table, tableRef] = useState<HTMLTableElement | null>(null)
  const [pane, setPane] = useState(0)
  useLayoutEffect(() => {
    const box = table === null ? null : sideScrollBox(table)
    return box === null ? undefined : watchWidth(box, () => setPane(contentRoom(box)))
  }, [table])
  return { pane, tableRef }
}
