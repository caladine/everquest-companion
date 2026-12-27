// inventory/useCleanupPage.ts — CLEANUP'S PAGE STATE (fork #59): what is picked and pressed, and the lists that come of it.

import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import type { CleanAct } from '@shared/cleanup/reasons'
import type { CleanRow } from '@shared/cleanup/rows'
import { CLEAN_COLS, cleanView, searchRows, type CleanCol, type CleanKind, type CleanPlace, type CleanView } from '@shared/cleanup/view'
import { namesUpNumbersDown, TABLE_SORT_KEYS } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { useGearOwnership } from '../gear/gearData'
import { useItemSearch } from '../planner/plannerPreset'
import type { ListTools } from './CleanupGroups'
import { useCleanupChoices, type CleanupChoices } from './cleanupStore'
import { keepName } from './keepMarks'
import { useCleanup, type CleanupState } from './useCleanupWorld'
import { useHeldItems, type HeldItemsState } from './useHeldItems'

const SORT: ColumnSortSpec<CleanCol> = { keys: CLEAN_COLS, initial: null, natural: namesUpNumbersDown<CleanCol>(CLEAN_COLS) }
const NONE: readonly CleanRow[] = []

/** One answer a press gives, with the way back. */
export interface Toast {
  text: string
  undo: () => void
}

export interface CleanupPage {
  held: HeldItemsState
  state: CleanupState
  choices: CleanupChoices
  place: CleanPlace
  setPlace: (p: CleanPlace) => void
  kind: CleanKind | null
  setKind: (k: CleanKind | null) => void
  setAct: (a: CleanAct | null) => void
  query: string
  setQuery: (q: string) => void
  /** null while the answer is worked out */
  view: CleanView | null
  /** what the search finds; null with nothing typed */
  found: { rows: readonly CleanRow[]; loading: boolean } | null
  tools: ListTools
  toast: Toast | null
  setToast: (t: Toast | null) => void
}

function useFound(state: CleanupState, typed: string, hits: readonly string[], loading: boolean): CleanupPage['found'] {
  const { answer, asked } = state
  return useMemo(() => {
    if (typed.trim() === '' || answer === null) return null
    const others = asked === hits ? hits.map(answer.ask) : NONE
    return { rows: searchRows(answer.rows, typed, others), loading: loading || asked !== hits }
  }, [answer, asked, typed, hits, loading])
}

/** The pressed rows and their buttons. */
function useRowTools(held: HeldItemsState, choices: CleanupChoices, exportAt: string, setToast: (t: Toast | null) => void): ListTools['row'] {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const onOpen = useCallback((id: string) => {
    setOpen((was) => {
      const next = new Set(was)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }, [])
  const { marks, press, blocked } = held.keep
  return useMemo(() => {
    const done = choices.doneAt(exportAt)
    const kept = (r: CleanRow): boolean => marks.keep.has(keepName(r.base))
    const { rules } = choices
    return {
      open,
      onOpen,
      kept,
      done: (r) => done.has(r.id),
      blocked: blocked ?? choices.blocked,
      rules: rules.raid || rules.eras.size + rules.zones.size + rules.effects.size > 0,
      onKeep: (r) => {
        const flip = (): void => press(r.base, 'keep')
        setToast({ text: kept(r) ? `${r.base} is judged again` : `${r.base} is kept`, undo: flip })
        flip()
      },
      onDone: (r) => {
        const flip = (): void => choices.pressDone(exportAt, r.id)
        setToast({ text: done.has(r.id) ? `${r.name} is back on the list` : `${r.name} is done`, undo: flip })
        flip()
      }
    }
  }, [open, onOpen, marks, press, blocked, choices, exportAt, setToast])
}

export function useCleanupPage(): CleanupPage {
  const held = useHeldItems()
  const choices = useCleanupChoices()
  // it always opens on the bags: they are what fills up
  const [place, setPlace] = useState<CleanPlace>('bags')
  const [kind, setKind] = useState<CleanKind | null>(null)
  const [act, setAct] = useState<CleanAct | null>(null)
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState<Toast | null>(null)
  const typed = useDeferredValue(query)
  const search = useItemSearch(typed, true)
  const hits = useMemo(() => search.hits.map((h) => h.name), [search.hits])
  const state = useCleanup(held, choices.rules, hits)
  const exportAt = useGearOwnership().payload.loadedAt ?? ''
  const row = useRowTools(held, choices, exportAt, setToast)
  const sort = useColumnSort(TABLE_SORT_KEYS.inventoryCleanup, SORT)
  const { answer } = state
  const view = useMemo(() => (answer === null ? null : cleanView(answer.rows, { place, kind, act, done: choices.doneAt(exportAt) })), [answer, place, kind, act, choices, exportAt])
  const found = useFound(state, typed, hits, search.loading)
  return { held, state, choices, place, setPlace, kind, setKind, setAct, query, setQuery, view, found, tools: { row, sort, mixed: place === 'all' || found !== null }, toast, setToast }
}
