// gapReadMiss.ts — whether a Gaps Copy click may read the wiki live, asked before the read, so the dialog
// can say WHY it did not: no key saved, or the saved one refused (owner, 2026-12-23,
// requirements/wiki-traffic.md). The key itself is wikiKey.ts's; `offline` is not a reason to skip the
// read here, since the read answers that itself, as it always has.

import type { WikiReadMiss } from '../shared/wikiKey'
import type { KeyMiss } from '../shared/gapShipped'
import { wikiKeyActions, wikiReadMiss } from './wikiKey'

/** On an answer the wiki was not asked for: the reason. */
export interface NotAsked {
  notAsked?: KeyMiss
}

type Ask = () => Promise<WikiReadMiss | null>
let ask: Ask = wikiReadMiss

/** No usable key, and which kind; null when a live read may be tried. */
export async function keyMiss(): Promise<KeyMiss | null> {
  const miss = await ask()
  return miss === 'offline' ? null : miss
}

/** Taken before a read: true once the key was saved again or deleted, so a miss may be the old key's and is not kept. */
export function keyWatch(): () => boolean {
  const at = wikiKeyActions()
  return () => wikiKeyActions() !== at
}

/** Tests: answer for the saved key; no argument puts the real one back. */
export function stubReadMiss(answer?: Ask): void {
  ask = answer ?? wikiReadMiss
}
