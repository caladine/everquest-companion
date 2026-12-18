// loot/LootTabs.tsx — the Loot tab's sections, "Ledger | Motes". Ledger is LootView, unchanged; Motes is the mote and
// fragment calculator (motes/MotesView.tsx, Malkil via the owner, 2026-12-16), which an item's page opens too
// (lootSection.ts). Currencies was a section here from 2026-12-06 ("we add currencies tab to the loot") until the owner
// moved it to the Inventory tab, 2026-12-17 ("maybe loot currencies should move to inventory and incorporated into
// that ?"): it is the Currencies place there (inventory/useCurrencyItems.ts), and every door opens it (lib/appLinks.tsx).
// The leveling/LevelingTabs.tsx shape: the section rides the history entry a link leaves, else the session's last.
// A deep link to an item opens Ledger, and so does a mote's "Open in Loot" (its item page, the ledger's pane takeover).

import { useState, type JSX } from 'react'
import { Box, Stack, Tab } from '@mui/material'
import { SectionTabs } from '../../components/SectionTabs'
import LootView, { type LootViewProps } from './LootView'
import { lastLootSection, setLastLootSection, useMotesAsks, type LootSection } from './lootSection'
import MotesView from './motes/MotesView'
import { useHistoryState } from '../../lib/useViewHistory'

/** The item the Ledger opens on arrival: the router's deep link, or a mote's "Open in Loot". `n` is the one nonce
 *  LootView keys its focus on, bumped by either. */
interface Focus {
  item: string | null
  n: number
}

export default function LootTabs(props: LootViewProps): JSX.Element {
  const nonce = props.focusNonce ?? 0
  const [stored, setSection] = useHistoryState<LootSection>('loot', 'section', () => ((props.focusItem ?? null) !== null ? 'ledger' : lastLootSection()))
  // a section this build no longer has (Currencies, moved to the Inventory tab) opens Ledger
  const section: LootSection = stored === 'motes' ? 'motes' : 'ledger'
  const asks = useMotesAsks()
  const [seenAsks, setSeenAsks] = useState(asks)
  if (asks !== seenAsks) {
    setSeenAsks(asks)
    setSection('motes')
  }
  const [seenNonce, setSeenNonce] = useState(nonce)
  const [focus, setFocus] = useState<Focus>(() => ({ item: props.focusItem ?? null, n: nonce }))
  if (nonce !== seenNonce) {
    setSeenNonce(nonce)
    setFocus((f) => ({ item: props.focusItem ?? null, n: f.n + 1 }))
    setLastLootSection('ledger')
    if (section !== 'ledger') setSection('ledger')
  }
  const openInLedger = (item: string): void => {
    setFocus((f) => ({ item, n: f.n + 1 }))
    setLastLootSection('ledger')
    setSection('ledger')
  }
  const consumed = (): void => {
    setFocus((f) => ({ ...f, item: null }))
    props.onFocusConsumed?.()
  }
  return (
    <Stack spacing={1.5} sx={{ minWidth: 0, height: '100%', minHeight: 0 }}>
      <SectionTabs
        value={section}
        onChange={(_e, v: LootSection) => {
          setLastLootSection(v)
          setSection(v)
        }}
      >
        <Tab value="ledger" label="Ledger" data-testid="loot-tab-ledger" />
        <Tab value="motes" label="Motes" data-testid="loot-tab-motes" />
      </SectionTabs>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {section === 'motes' && <MotesView onOpenLoot={openInLedger} />}
        {section === 'ledger' && <LootView {...props} focusItem={focus.item} focusNonce={focus.n} onFocusConsumed={consumed} />}
      </Box>
    </Stack>
  )
}
