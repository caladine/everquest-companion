// spellUpgradesLink — the door into Spells > Upgrades (every spell you hold ranked by what its next motes buy)
// from the Suggested set's mote advice (fork #57), published by context like motesLink.tsx. Null where no app
// publishes it (an overlay, a unit harness), and nothing is drawn there.

import { createContext, useContext } from 'react'

export const SpellUpgradesLinkContext = createContext<(() => void) | null>(null)

export function useSpellUpgradesLink(): (() => void) | null {
  return useContext(SpellUpgradesLinkContext)
}
