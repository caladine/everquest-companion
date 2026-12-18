// IPC: what each class loadout has equipped (fork #43; shared/loadoutGear.ts, main/loadoutGear.ts). Read the active
// character's memory, file a pending export under a loadout, forget a loadout or a pending export. Every payload is
// the renderer's, so it is checked here; a refused one changes nothing and answers the state as it is.

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { fileExport, forgetGear, normalizeClasses } from '../../shared/loadoutGear'
import { getLoadoutGear, updateLoadoutGear } from '../loadoutGear'
import { activeCharId } from '../session'

export function registerLoadoutGearIpc(): void {
  ipcMain.handle(IPC.loadoutGearGet, () => getLoadoutGear(activeCharId()))
  ipcMain.handle(IPC.loadoutGearFile, (_e, payload: unknown) => {
    const { at, classes } = (payload ?? {}) as { at?: unknown; classes?: unknown }
    const ok = normalizeClasses(classes)
    if (typeof at !== 'number' || ok === null) return getLoadoutGear(activeCharId())
    return updateLoadoutGear(activeCharId(), (s) => fileExport(s, at, ok))
  })
  ipcMain.handle(IPC.loadoutGearForget, (_e, payload: unknown) => {
    const { loadout, pending } = (payload ?? {}) as { loadout?: unknown; pending?: unknown }
    const what = { ...(typeof loadout === 'string' ? { loadout } : {}), ...(typeof pending === 'number' ? { pending } : {}) }
    if (what.loadout === undefined && what.pending === undefined) return getLoadoutGear(activeCharId())
    return updateLoadoutGear(activeCharId(), (s) => {
      const next = forgetGear(s, what)
      return next.loadouts.length === s.loadouts.length && next.pending.length === s.pending.length ? s : next
    })
  })
}
