// useOverlaySpellIconOf - a spell's gem icon id by name in an overlay window (the buff timer bars;
// owner, 2026-12-21, "spell icons on the buff overlay", then "slimmer and smarter and more efficient
// for performance and space").
//
// THE SLIM TABLE, NOT THE DATASET. Main builds the name -> icon id table once (`spells:iconTable`,
// `shared/spellIconIndex.ts` spellIconTable) and this window indexes it with `spellIconLookup`, the
// same match rule the Buffs tab's index runs over the whole level-unlock dataset. The table is only the
// rows that carry an icon and win a key, a few tens of KB where the dataset is about 0.9 MB.
//
// ONE PULL PER WINDOW, held (`heldPull`), and the lookup built once per landed table. Held until the
// EverQuest folder changes (`eqOverlay.onEqConfigChanged`, the main window's signal, sent to every
// window): another folder is another spells_us.txt, so the table is asked again and the open bars
// redraw with it. A failed pull is the empty table: every row then draws GemIcon's empty box.

import { useEffect, useState } from 'react'
import { heldPull } from '../../../shared/heldPull'
import { EMPTY_SPELL_ICON_TABLE, spellIconLookup, type SpellIconOf, type SpellIconTable } from '../../../shared/spellIconIndex'

const NONE: SpellIconOf = () => undefined

let built: { from: SpellIconTable; lookup: SpellIconOf } | null = null
const held = heldPull({
  pull: () => window.eqOverlay.getSpellIconTable(),
  empty: EMPTY_SPELL_ICON_TABLE,
  staleOn: (cb) => void window.eqOverlay.onEqConfigChanged(cb)
})
const lookupNow = (): Promise<SpellIconOf> =>
  held.get().then((t) => {
    if (built?.from !== t) built = { from: t, lookup: spellIconLookup(t) }
    return built.lookup
  })

export function useOverlaySpellIconOf(): SpellIconOf {
  const [iconOf, setIconOf] = useState<SpellIconOf>(() => built?.lookup ?? NONE)
  useEffect(() => {
    let live = true
    const load = (): void => {
      void lookupNow().then((i) => {
        if (live) setIconOf(() => i)
      })
    }
    load()
    const off = held.onStale(load)
    return () => {
      live = false
      off()
    }
  }, [])
  return iconOf
}
