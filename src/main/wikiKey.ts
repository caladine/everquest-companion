// STUB (branch wiki-key-gaps): the real file is the core agent's, and replaces this one at the merge.
import type { WikiReadMiss } from '../shared/wikiKey'

/** Why a live wiki read cannot be tried now; null when it may be. */
export function wikiReadMiss(): Promise<WikiReadMiss | null> {
  return Promise.resolve(null)
}
