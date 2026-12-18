// loadoutGear.ts — the main half of WHAT EACH LOADOUT HAS EQUIPPED (fork #43; the rules are shared/loadoutGear.ts).
//
// Every inventory read (startup and the watch, session.ts `loadInventoryNow`) keeps the export's worn slots as a
// pending snapshot for the active character, at the file's own time. Main cannot file it: which loadout was in
// force is a join against the class-combo module, which the renderer holds. The Inventory tab files each pending
// snapshot a stated loadout covers (`loadoutGear:file`) and can forget one (`loadoutGear:forget`); ipc/loadoutGear.ts.
//
// Kept in the settings store under `loadoutGear`, by main's `characterId` (the `buffCastOn` precedent): additive
// and optional, absent reads as nothing remembered, no schema bump. The renderer's payloads are checked here.

import { IPC } from '../shared/ipc'
import { normalizeLoadoutGearStore, noteExport, withCharacter, EMPTY_LOADOUT_GEAR, type GearSnapshot, type LoadoutGearState } from '../shared/loadoutGear'
import { settingsStore } from './store'
import { sendToMain } from './windows'

export function getLoadoutGear(charId: string): LoadoutGearState {
  if (charId === '') return EMPTY_LOADOUT_GEAR
  return normalizeLoadoutGearStore(settingsStore.get('loadoutGear'))[charId] ?? EMPTY_LOADOUT_GEAR
}

/** Apply one move to a character's state; writes, and pushes when `announce`, only when it moved. */
export function updateLoadoutGear(charId: string, move: (s: LoadoutGearState) => LoadoutGearState, announce = true): LoadoutGearState {
  if (charId === '') return EMPTY_LOADOUT_GEAR
  const all = normalizeLoadoutGearStore(settingsStore.get('loadoutGear'))
  const prev = all[charId] ?? EMPTY_LOADOUT_GEAR
  const next = move(prev)
  if (next === prev) return prev
  settingsStore.set('loadoutGear', withCharacter(all, charId, next))
  if (announce) sendToMain(IPC.onLoadoutGear, next)
  return next
}

/**
 * Keep an inventory read's worn slots (`InventoryLoadResult.worn`) as a pending snapshot for the character; a no-op
 * when that export is already kept or wears nothing. Never throws into the read.
 *
 * `announce` is false for the read inside a character switch (session.ts `attachCharacter`): that read runs BEFORE
 * `onCharacter` goes out, so a push then would reach a renderer still holding the OLD character's combo intervals,
 * and it would file the new character's export under the old character's loadout (main files under `activeCharId()`,
 * already the new one). The window asks again on `onCharacter` (useLoadoutGear.ts), once its intervals are cleared.
 */
export function noteInventoryGear(charId: string, worn: GearSnapshot, announce: boolean): void {
  try {
    if (Number.isFinite(worn.at) && worn.slots.length > 0) updateLoadoutGear(charId, (s) => noteExport(s, worn), announce)
  } catch {
    // a remembered loadout is a convenience: a failure here must never cost the inventory read
  }
}
