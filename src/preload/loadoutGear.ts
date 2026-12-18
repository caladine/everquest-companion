// preload/loadoutGear.ts — what each class loadout has equipped (fork #43; shared/loadoutGear.ts), spread into `api`
// in index.ts.

import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { ClassAbbr } from '../shared/classCombo'
import type { LoadoutGearState } from '../shared/loadoutGear'

export const loadoutGearBridge = {
  /** The active character's filed loadouts and pending exports. */
  getLoadoutGear: (): Promise<LoadoutGearState> => ipcRenderer.invoke(IPC.loadoutGearGet),
  /** File a pending export under the loadout stated at its time; resolves to the state after. */
  fileLoadoutGear: (at: number, classes: ClassAbbr[]): Promise<LoadoutGearState> => ipcRenderer.invoke(IPC.loadoutGearFile, { at, classes }),
  /** Forget a loadout (`loadoutKey`) or a pending export (its time); resolves to the state after. */
  forgetLoadoutGear: (what: { loadout?: string; pending?: number }): Promise<LoadoutGearState> => ipcRenderer.invoke(IPC.loadoutGearForget, what),
  /** The state after an export was kept or a change. Returns the unsubscribe. */
  onLoadoutGear: (cb: (s: LoadoutGearState) => void): (() => void) => {
    const listener = (_e: unknown, s: LoadoutGearState): void => cb(s)
    ipcRenderer.on(IPC.onLoadoutGear, listener)
    return () => ipcRenderer.removeListener(IPC.onLoadoutGear, listener)
  }
}
