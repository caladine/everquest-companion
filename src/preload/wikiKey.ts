import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { WikiKeyReply, WikiKeyStatus } from '../shared/wikiKey'
import { push } from './subscribe'

/** The player's own wiki key (requirements/wiki-traffic.md, 2026-12-23). It goes in and never comes back out. */
export const wikiKeyBridge = {
  wikiKeyStatus: (): Promise<WikiKeyStatus> => ipcRenderer.invoke(IPC.wikiKeyStatus),
  wikiKeySave: (key: string): Promise<WikiKeyReply> => ipcRenderer.invoke(IPC.wikiKeySave, key),
  wikiKeyDelete: (): Promise<WikiKeyReply> => ipcRenderer.invoke(IPC.wikiKeyDelete),
  /** One small wiki read with the saved key; nothing is sent without one, or with a refused one. */
  wikiKeyTest: (): Promise<WikiKeyReply> => ipcRenderer.invoke(IPC.wikiKeyTest),
  /** Subscribe to the key's state changing (saved, deleted, accepted, refused). Returns an unsubscribe function. */
  onWikiKeyStatus: push<WikiKeyStatus>(IPC.onWikiKeyStatus)
}
