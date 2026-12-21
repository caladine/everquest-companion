// useOverlaySpellIconOf - a spell's gem icon id by name in an overlay window (the buff timer bars;
// owner, 2026-12-21, "spell icons on the buff overlay").
//
// THE MAIN WINDOW'S INDEX, THE MAIN WINDOW'S DATA. The index is `shared/spellIconIndex.ts`, as on the
// Buffs tab; the data is the same level-unlock invoke (`eqOverlay.getLevelUnlocks`, the app bridge's
// member under its own name). Only the pull is this window's own, because `useLevelUnlocks` reaches
// `window.eq` and the main window's module and profile hooks, which an overlay does not have; and the
// icon ids need none of what that hook adds (era marks, rank levels).
//
// ONE PULL PER WINDOW, held (`heldPull`), and the index built once from it. A failed pull is the empty
// dataset: every row then draws GemIcon's empty box. Not dropped on an EverQuest-folder change (main
// tells the main window only); reopening the overlay pulls again.

import { useEffect, useState } from 'react'
import { heldPull } from '../../../shared/heldPull'
import { EMPTY_UNLOCK_DATA } from '../../../shared/levelUnlocks'
import { spellIconIndex, type SpellIconOf } from '../../../shared/spellIconIndex'

const NONE: SpellIconOf = () => undefined

let index: SpellIconOf | null = null
const held = heldPull({
  pull: () => window.eqOverlay.getLevelUnlocks(),
  empty: EMPTY_UNLOCK_DATA,
  staleOn: () => undefined
})
const built = (): Promise<SpellIconOf> =>
  held.get().then((d) => {
    index ??= spellIconIndex(d)
    return index
  })

export function useOverlaySpellIconOf(): SpellIconOf {
  const [iconOf, setIconOf] = useState<SpellIconOf>(() => index ?? NONE)
  useEffect(() => {
    let live = true
    void built().then((i) => {
      if (live) setIconOf(() => i)
    })
    return () => {
      live = false
    }
  }, [])
  return iconOf
}
