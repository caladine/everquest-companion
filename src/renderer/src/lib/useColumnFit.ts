// lib/useColumnFit.ts: the React side of `columnFit.ts`. Measures in the app's own font (the theme's
// family, through the canvas in `textWidth.ts`) and works the widths out once per change of the rows, the
// columns or the user's dragged widths, never on a scroll or a hover.

import { useMemo } from 'react'
import { useTheme } from '@mui/material'
import { fitColumns, MUI_TABLE_METRICS, type FitColumn, type FitMetrics, type FitRows, type FitWidths, type Measure } from './columnFit'
import { textWidth } from './textWidth'

/** A measure in the theme's font family. */
export function useMeasure(): Measure {
  const family = useTheme().typography.fontFamily ?? 'sans-serif'
  return useMemo(() => (text: string, size: number, weight: number) => textWidth(text, `${String(weight)} ${String(size)}px ${family}`), [family])
}

/** The widths a player dragged and the panel that holds them (`useColumnWidths`). */
export interface DraggedWidths {
  user: Readonly<Record<string, number>> | null
  pane: number
}
const NOTHING_DRAGGED: DraggedWidths = { user: null, pane: 0 }

/**
 * The columns' widths over `rows` (see `columnFit.ts` for the rule). `cols` and `metrics` should keep one
 * identity (a module constant or a memo): they are what the answer is memoised on, with the rows.
 */
export function useColumnFit<R>(
  cols: readonly FitColumn<R>[],
  rows: FitRows<R>,
  metrics: FitMetrics = MUI_TABLE_METRICS,
  dragged: DraggedWidths = NOTHING_DRAGGED
): FitWidths {
  const measure = useMeasure()
  const user = dragged.user
  // The panel only holds dragged widths, so with none a window resize measures nothing again.
  const pane = user === null ? 0 : dragged.pane
  return useMemo(() => fitColumns(cols, rows, measure, { metrics, user, pane }), [cols, rows, measure, metrics, user, pane])
}
