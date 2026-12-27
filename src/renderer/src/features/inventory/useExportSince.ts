// inventory/useExportSince.ts — THE INVENTORY EXPORT'S TIME AND WHAT CAME IN AFTER IT, for the title bar's Exports button and
// the Inventory tab's Cleanup. Taken out of components/ExportsMenu.tsx (2026-12-27).

import { useMemo } from 'react'
import { CRAFTING_MODULE, type CraftingSnap } from '@shared/crafting'
import { acquiredFromCrafting, lootedSinceExport } from '@shared/outputs/heldExport'
import type { StorageSnapshots } from '@shared/outputs/storageSnapshots'
import type { LootSnap, ProgressionSnap } from '@shared/types'
import { useModule } from '../../lib/useModule'
import { useHeldProgress } from '../posky/progressStore'
import { rebaselineInstant } from './countSource'

const NO_LOOT: LootSnap = []

export interface ExportSince {
  /** when the export was written; undefined with none */
  at: number | undefined
  /** the items the log shows arriving after it, each once */
  since: readonly string[]
  storages: StorageSnapshots | undefined
}

/** `counts`: the items worth naming; a stable function. */
export function useExportSince(counts?: (item: string) => boolean): ExportSince {
  const [progress] = useHeldProgress()
  const loot = useModule<LootSnap>('loot') ?? NO_LOOT
  const crafting = useModule<CraftingSnap>(CRAFTING_MODULE)
  const progression = useModule<ProgressionSnap>('progression')
  const at = rebaselineInstant(progress?.inventorySource) ?? undefined
  const acquired = useMemo(() => acquiredFromCrafting(crafting, progression), [crafting, progression])
  const since = useMemo(() => lootedSinceExport(loot, at, counts, acquired), [loot, at, counts, acquired])
  return { at, since, storages: progress?.inventoryStorages }
}
