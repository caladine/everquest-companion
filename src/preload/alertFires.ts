// preload/alertFires.ts - the recent fires of app-signal alerts (shared/alertAppFires.ts), which
// main holds because the engine has no command to take one. Its own slice, spread into `api` in
// index.ts, because that file is past the size where a new bridge method goes inline.

import { ipcRenderer } from 'electron'
import { push } from './subscribe'
import { IPC } from '../shared/ipc'
import type { FireHistory } from '../shared/alertAppFires'

export const alertFiresBridge = {
  /** Every app-signal fire held for this launch, by alert id. */
  getAppFires: (): Promise<FireHistory> => ipcRenderer.invoke(IPC.getAppFires),
  /** The same, each time one is recorded. Returns the unsubscribe. */
  onAppFires: push<FireHistory>(IPC.onAppFires)
}
