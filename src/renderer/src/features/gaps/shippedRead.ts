// shippedRead.ts — a Copy click the wiki was not asked for (no usable key; owner, 2026-12-23): the reason,
// with what the app's own data knows of the page (main/gapShippedPage.ts). No request.

import { localDayOfIso, unbrokenDays } from '@shared/localDay'
import type { KeyMiss, ShippedKind, ShippedPage } from '@shared/gapShipped'
import { refreshWikiKeyState } from '../../lib/wikiKeyState'

/** `shipped` null: the app's own data could not be read either. */
export interface ShippedRead {
  state: 'shipped'
  miss: KeyMiss
  shipped: ShippedPage | null
}

export async function readShipped(miss: KeyMiss, kind: ShippedKind, name: string, title?: string): Promise<ShippedRead> {
  void refreshWikiKeyState()
  try {
    return { state: 'shipped', miss, shipped: await window.eq.gapShippedPage(kind, name, title) }
  } catch {
    return { state: 'shipped', miss, shipped: null }
  }
}

/** A stamp of the app's data as the player's own day. */
export const shippedDay = (iso: string): string => unbrokenDays(localDayOfIso(iso))
