// STUB (branch wiki-key-gaps): the real bridge is the core agent's, and replaces this one at the merge.
import type { WikiKeyStatus } from '../shared/wikiKey'

export const wikiKeyBridge = {
  wikiKeyStatus: (): Promise<WikiKeyStatus> => Promise.resolve({ state: 'saved', encryptionAvailable: true })
}
