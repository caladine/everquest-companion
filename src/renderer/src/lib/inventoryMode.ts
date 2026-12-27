// lib/inventoryMode.ts — which half of the Inventory tab is open, the List or Cleanup (fork #59): kept across restarts.

export type InventoryMode = 'list' | 'cleanup'

export const INVENTORY_MODE_KEY = 'eq.inventory.mode'

export const readInventoryMode = (raw: string | null): InventoryMode => (raw === 'cleanup' ? 'cleanup' : 'list')

/** For a link into the tab that needs one of them. */
export function rememberInventoryMode(mode: InventoryMode): void {
  try {
    localStorage.setItem(INVENTORY_MODE_KEY, mode)
  } catch {
    // The tab opens on the last one it could store.
  }
}
