// lib/useSpellbookDump.ts — THE CHARACTER'S SPELLBOOK AS THE APP KNOWS IT: the last `/outputfile spellbook`
// plus every spell the log saw scribed after it (shared/ownedLog.ts; the dump stays the authority when
// newer). The Spellbook's "I have" chips and the World map's ports read it here.
//
// Asked fresh when `on` turns true, on Refresh, on a character switch, and whenever the game writes the export again
// (main follows the file, src/main/outputs/spellbookWatch.ts; owner, 2026-12-17: "just update?"). An answer belongs to the
// character it was asked for (characterEpoch.ts) and to the last ask, so a late reply shows nobody
// else's book.

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { SpellbookSnapshot } from '@shared/outputs/spellbook'
import { bookWithScribed, OWNED_LOG_MODULE, type OwnedLogSnap } from '@shared/ownedLog'
import { characterEpoch, heldNow, holdFor, type Held } from './characterEpoch'
import { createSharedAsk } from './sharedAsk'
import { useModule } from './useModule'

interface Answer {
  book: SpellbookSnapshot | null
  /** epoch ms the answer arrived: when the app last read the file */
  readAt: number
}

export interface SpellbookDump {
  /** the book; null when this character has no readable dump; undefined until the answer */
  book: SpellbookSnapshot | null | undefined
  /** when the app read it, for the freshness line; null before that and with no dump */
  readAt: number | null
  refresh: () => void
}

/**
 * ONE BOOK FOR EVERY READER (2026-12-27): each reader held an answer of its own and asked on its own switches, so Best in
 * slot's buffs, which read the book twice (here and through `useKnownSpells`), kept counting an export that was gone. Any
 * reader's ask now answers all of them.
 *
 * The last answer is there for the next mount (owner, 2026-12-15: "best in slot page loads REALLY slow"): a remount shows
 * it while it asks again, so a reader does not draw "no book yet" and then the book, working out everything it feeds twice
 * (Best in slot's buffs searched the sheet again on every visit). Another character's answer is never shown (`heldNow`).
 */
const BOOK = createSharedAsk<Held<Answer>>(() => {
  const epoch = characterEpoch()
  const answer = (book: SpellbookSnapshot | null): Held<Answer> | null => holdFor(epoch, { book, readAt: Date.now() })
  // A failed read is no book: every reader then says what to type rather than guessing.
  return window.eq.getSpellbook().then(answer, () => answer(null))
})

/** Another character: the old book goes at once, and theirs is asked for. */
function switched(): void {
  BOOK.clear()
  BOOK.ask()
}

export function useSpellbookDump(on = true): SpellbookDump {
  const held = useSyncExternalStore(BOOK.subscribe, BOOK.snapshot)
  useEffect(() => (on ? window.eq.onCharacter(switched) : undefined), [on])
  useEffect(() => (on ? window.eq.onSpellbookChanged(BOOK.ask) : undefined), [on])
  useEffect(() => {
    if (on) BOOK.ask()
  }, [on])
  const got = heldNow(held)
  const log = useModule<OwnedLogSnap>(OWNED_LOG_MODULE)
  const dump = got?.book
  const book = useMemo(() => (dump === undefined ? undefined : bookWithScribed(dump, log)), [dump, log])
  return { book, readAt: dump ? (got?.readAt ?? null) : null, refresh: BOOK.ask }
}
