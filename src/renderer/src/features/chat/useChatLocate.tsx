// chat/useChatLocate.tsx — a click on a Chat panel message finds it in the table (Malkil, 2026-12-20: "it should
// locate the corresponding message in the main chat log ... without further filtering than normal, so that the user
// can see the surrounding conversation"). The table scrolls to it and lights it (ChatTable `locate`); no filter is
// added. A message the table's own filters leave out cannot be scrolled to: a note in the toolbar says so until Clear
// filters brings it in (the table then scrolls to it) or the note is dismissed.

import { useCallback, useRef, useState, type JSX } from 'react'
import type { ChatRow } from '@shared/chat'
import { TagChip } from '../../lib/TagChip'
import type { ChatLocate } from './ChatTable'

export interface ChatLocateState {
  /** the message the table is asked to find, or null; null too until the table's rows match the search box */
  target: ChatLocate | null
  /** the panel's click */
  onLocate: (id: number) => void
  /** the table scrolled to it: the ask is done, so a later search that leaves the message out is not told it is hidden */
  onLocated: (seq: number) => void
  /** the asked message is not among the table's rows */
  hidden: boolean
  dismiss: () => void
}

/** `shown` is the table's rows after its filters; `closeDrawer` is the narrow window's panel drawer close, which covers
 *  the table and so gets out of the way. `settled`: the rows match the search box. The table scrolls once per ask, and for
 *  one render after a Jump its rows are still the old search's few hits: a scroll among those left the full log at its
 *  top (issue #48), so the ask waits. */
export function useChatLocate(shown: readonly ChatRow[], settled: boolean, closeDrawer: (() => void) | undefined): ChatLocateState {
  const [target, setTarget] = useState<ChatLocate | null>(null)
  // never restarts: the table remembers the last seq it served, past the ask itself
  const lastSeq = useRef(0)
  const onLocate = useCallback(
    (id: number) => {
      lastSeq.current += 1
      setTarget({ id, seq: lastSeq.current })
      closeDrawer?.()
    },
    [closeDrawer]
  )
  const onLocated = useCallback((seq: number) => setTarget((was) => (was?.seq === seq ? null : was)), [])
  const hidden = settled && target !== null && !shown.some((r) => r.i === target.id)
  return { target: settled ? target : null, onLocate, onLocated, hidden, dismiss: () => setTarget(null) }
}

export function LocateHiddenNote({ locate }: { locate: ChatLocateState }): JSX.Element | null {
  if (!locate.hidden) return null
  return <TagChip size="clickable" label="That message is hidden by the filters: Clear filters shows it" onDelete={locate.dismiss} data-testid="chat-locate-hidden" />
}
