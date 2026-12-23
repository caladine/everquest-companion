// gapShippedPage.ts — what the app's own data knows of a wiki page, for a Copy click the wiki was not
// asked for (no usable key; owner, 2026-12-23): whether the title was listed when the data was built
// (wikiTitles.ts), and the committed record of the page. No request, and nothing cached.

import type { GapVerdict } from '../shared/gaps'
import { lookupVerdict } from '../shared/gapExistingPage'
import type { ShippedKind, ShippedPage } from '../shared/gapShipped'
import type { MobData, MobEntry } from '../shared/types'
import { readCorpus } from './data/corpusFiles'
import { itemDbScrapedAt, normalizeItemName } from './itemLookup'
import { itemsByAnyName } from './itemOtherNames'
import { itemKey, type ItemDbFile } from './itemsDb'
import { resolveMobIdentity } from './mobAliases'
import { localMobEntry, mobCatalog } from './mobLookupLocal'
import { listedTitle, wikiTitlesBuiltAt } from './wikiTitles'
import questsJson from '../renderer/src/data/eqlegends/quests.json'

/** The name the wiki is asked for: an item without its `+N`, a mob by the roster's spelling. */
const askedName = (kind: ShippedKind, name: string): string => (kind === 'item' ? normalizeItemName(name) : kind === 'mob' ? resolveMobIdentity(name).canonical : name)

/** The row's verdict off the title list. Not listed is `unchecked`, never `noPage`: the wiki was not asked. */
export function listedVerdict(domain: 'item' | 'mob', name: string): GapVerdict {
  const asked = askedName(domain, name)
  const page = listedTitle(asked)
  return page === undefined ? 'unchecked' : lookupVerdict(asked, { page })
}

/** The record of the page under this title, or of the page this redirect lands on; never a cousin of the same in-game name. */
function mobOnPage(title: string): MobEntry | undefined {
  const exact = mobCatalog().find((m) => m.page === title)
  if (exact !== undefined) return exact
  const near = localMobEntry(title)
  const same = (t: string): boolean => t.toLowerCase() === title.toLowerCase()
  return near !== null && (same(near.page) || (near.otherNames ?? []).some(same)) ? near : undefined
}

function shippedMob(name: string, title: string | undefined): Pick<ShippedPage, 'page' | 'mob'> {
  const asked = title ?? askedName('mob', name)
  // A row that knows no title may be a page titled otherwise, found by its in-game name as the live search finds it.
  const listed = listedTitle(asked) ?? (title === undefined ? localMobEntry(asked)?.page : undefined)
  if (listed === undefined) return {}
  const mob = mobOnPage(listed)
  return mob === undefined ? { page: listed } : { page: mob.page, mob }
}

function shippedItem(title: string): Pick<ShippedPage, 'page' | 'dropsFrom'> {
  const entry = itemsByAnyName((readCorpus('items') as ItemDbFile).items)[itemKey(title)] as ItemDbFile['items'][string] | undefined
  if (entry !== undefined) return { page: entry.page, dropsFrom: [...new Set((entry.dropsFrom ?? []).map((d) => d.mob))] }
  const listed = listedTitle(askedName('item', title))
  return listed === undefined ? {} : { page: listed }
}

/** A quest page: a task name ending in `?` also by the title without it, as the live read asks (gapQuestLive.ts). */
function shippedQuest(title: string): Pick<ShippedPage, 'page'> {
  const page = listedTitle(title) ?? (/\?\s*$/.test(title) ? listedTitle(title.replace(/\?+\s*$/, '')) : undefined)
  return page === undefined ? {} : { page }
}

export function shippedPage(kind: ShippedKind, name: string, title?: string): ShippedPage {
  const found = kind === 'mob' ? shippedMob(name, title) : kind === 'item' ? shippedItem(title ?? name) : shippedQuest(title ?? name)
  const dataAt = kind === 'mob' ? (readCorpus('mobs') as MobData).scrapedAt : kind === 'item' ? itemDbScrapedAt() : questsJson.scrapedAt
  return { titlesAt: wikiTitlesBuiltAt(), dataAt, ...found }
}
