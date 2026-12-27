// inventory/InventoryTab.tsx — the Inventory tab's view check, in its own file for App.tsx's reason (the
// Collections tab does the same). Keyed by character: what is held is one character's. The List (what each item is for)
// and Cleanup (what can go, fork #59) are two views of the same export, and the pick is remembered.

import { type JSX, lazy, Suspense } from 'react'
import type { View } from '../../appViews'
import type { AppRouting } from '../../appRouting'
import { ViewToggle } from '../../components/ViewToggle'
import { INVENTORY_MODE_KEY, readInventoryMode, type InventoryMode } from '../../lib/inventoryMode'
import { useRawPref } from '../combat/useCombatPrefs'
import InventoryView from './InventoryView'

const CleanupView = lazy(() => import('./CleanupView'))

const MODES: readonly { value: InventoryMode; label: string; testId: string }[] = [
  { value: 'list', label: 'List', testId: 'inventory-mode-list' },
  { value: 'cleanup', label: 'Cleanup', testId: 'inventory-mode-cleanup' }
]

function Inventory({ routing }: { routing: AppRouting }): JSX.Element {
  const [stored, store] = useRawPref(INVENTORY_MODE_KEY)
  const mode = readInventoryMode(stored)
  const toggle = <ViewToggle label="Inventory view" value={mode} options={MODES} onChange={store} testId="inventory-mode" />
  if (mode === 'list') return <InventoryView nav={routing.nav} toggle={toggle} onOpenLoot={routing.openLoot} />
  return (
    <Suspense fallback={null}>
      <CleanupView nav={routing.nav} toggle={toggle} onOpenBis={() => routing.openViewBack('bis')} />
    </Suspense>
  )
}

export function InventoryTab({ view, viewKey, routing }: { view: View; viewKey: string; routing: AppRouting }): JSX.Element | null {
  return view === 'inventory' ? <Inventory key={viewKey} routing={routing} /> : null
}
