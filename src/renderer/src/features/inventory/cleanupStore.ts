// inventory/cleanupStore.ts — CLEANUP'S SETTINGS AND DONE MARKS (fork #59): one set of marks a character, like the app's
// other per-character choices (lib/characterMarks.ts). What each mark says is shared/cleanup/choices.ts.

import { useMemo, useSyncExternalStore } from 'react'
import { doneSince, readRules, withDone, withKey, withSkill } from '@shared/cleanup/choices'
import type { CleanupRules } from '@shared/cleanup/types'
import type { Tradeskill } from '@shared/tradeskills'
import { createMarksStore, marksBlockedText } from '../../lib/characterMarks'

export const CLEANUP_KEY = 'eq.inventory.cleanup.byCharacter'

const store = createMarksStore({ key: CLEANUP_KEY, storage: () => localStorage, bridge: () => window.eq })

export interface CleanupChoices {
  rules: CleanupRules
  /** the rows marked done since the export of this time */
  doneAt: (exportAt: string) => ReadonlySet<string>
  setSkill: (skill: Tradeskill, level: number | 'no' | null) => void
  /** one "always keep" choice pressed on or off: `keep:quests`, `era:kunark`, `zone:plane of hate` */
  toggle: (key: string) => void
  pressDone: (exportAt: string, id: string) => void
  /** why the settings are greyed (no character yet); null when they work */
  blocked: string | null
}

const setSkill = (skill: Tradeskill, level: number | 'no' | null): void => store.edit((keys) => withSkill(keys, skill, level))
const toggle = (key: string): void => store.edit((keys) => withKey(keys, key))
const pressDone = (exportAt: string, id: string): void => store.edit((keys) => withDone(keys, exportAt, id))

/** What the judge reads of the marks: everything but Done, so a row marked done judges nothing again. */
const ruleText = (keys: ReadonlySet<string>): string => [...keys].filter((k) => !k.startsWith('done:')).sort().join('\n')

export function useCleanupChoices(): CleanupChoices {
  const snap = useSyncExternalStore(store.subscribe, store.snapshot)
  const text = ruleText(snap.keys)
  const rules = useMemo(() => readRules(new Set(text === '' ? [] : text.split('\n'))), [text])
  return useMemo(
    () => ({ rules, doneAt: (at) => doneSince(snap.keys, at), setSkill, toggle, pressDone, blocked: marksBlockedText(snap.status, 'Cleanup settings') }),
    [snap, rules]
  )
}
