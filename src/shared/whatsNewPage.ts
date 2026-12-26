// shared/whatsNewPage.ts - the What's new page's standing notices, and what the player has read of it
// (owner, 2026-12-23: "I think we need a dedicated what's new page on the side not just hidden in
// prefences"; docs/community/requirements/whats-new.md). Pure and node-tested: features/whatsnew/
// session.ts holds the state, and this file never imports the notes, so the boot chunk stays small.

import { compareVersions } from './update'
import { WIKI_KEY_SECTION } from './wikiKey'

/** A short notice at the top of the page that belongs to no release. */
export interface StandingNotice {
  /** Never reused or renamed: the read and hidden lists keep it. */
  id: string
  title: string
  /** One short sentence or two each. */
  lines: readonly string[]
  /** The button, and the Preferences section it opens. */
  action?: { label: string; prefsSection: string }
}

/** Every standing notice, newest first. A later one is one entry here. */
export const STANDING_NOTICES: readonly StandingNotice[] = [
  {
    id: 'wiki-key-2026-12',
    title: 'You do not need a wiki account or key to use this app',
    lines: [
      'One optional extra changes on December 31. If you edit the wiki, Copy on the Wiki Gaps tab needs a free key from the wiki to read the live page.',
      "Without a key, Copy and the wiki's drop numbers use the wiki data shipped with the app. Everything else works as before.",
      'If you send loot reports to the wiki, your Bot password is separate and stays as it is.'
    ],
    action: { label: 'Add a wiki key (optional)', prefsSection: WIKI_KEY_SECTION }
  }
]

/** Renderer localStorage, app-wide: one JSON object, a `WhatsNewRead`. */
export const WHATS_NEW_READ_KEY = 'eq.whatsnew'

/** What the player has read. The store's `lastSeenNotesVersion` cannot say it: it counts the original
 *  app's versions, which stopped at 1.16.0, so no community release is ever above it. */
export interface WhatsNewRead {
  /** The app version whose notes were last opened; null before the first launch with this page. */
  release: string | null
  /** Ids of the notices that were on screen once. */
  notices: readonly string[]
  /** Ids of the notices the player hid. */
  hidden: readonly string[]
}

const ids = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []

/** The stored record. Absent or junk is nothing read, nothing hidden. */
export function parseWhatsNewRead(raw: string | null): WhatsNewRead {
  let v: unknown = null
  try {
    v = JSON.parse(raw ?? 'null')
  } catch {
    // junk reads as absent
  }
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  return { release: typeof o.release === 'string' ? o.release : null, notices: ids(o.notices), hidden: ids(o.hidden) }
}

/** The first launch with this page starts from the version it runs: a new install is never told it
 *  was updated. Later versions are then news. */
export function seedRelease(read: WhatsNewRead, version: string): WhatsNewRead {
  return read.release === null ? { ...read, release: version } : read
}

/** The notices to draw: all but the hidden ones. */
export function shownNotices(read: WhatsNewRead, all = STANDING_NOTICES): StandingNotice[] {
  return all.filter((n) => !read.hidden.includes(n.id))
}

/** How many of the current notices the player hid (the "Show hidden" count). */
export function hiddenNoticeCount(read: WhatsNewRead, all = STANDING_NOTICES): number {
  return all.length - shownNotices(read, all).length
}

/** Every shown notice marked read. The same object when nothing changes. */
export function readNotices(read: WhatsNewRead, all = STANDING_NOTICES): WhatsNewRead {
  const fresh = shownNotices(read, all).filter((n) => !read.notices.includes(n.id))
  return fresh.length === 0 ? read : { ...read, notices: [...read.notices, ...fresh.map((n) => n.id)] }
}

/** The sidebar row's mark: a shown notice never read, the original app's notes still new
 *  (`originalNew`), or a running version above the last one read. `version` is null until main answers. */
export function whatsNewUnread(
  read: WhatsNewRead,
  now: { version: string | null; originalNew: boolean },
  all = STANDING_NOTICES
): boolean {
  if (now.originalNew || readNotices(read, all) !== read) return true
  return now.version !== null && read.release !== null && compareVersions(now.version, read.release) > 0
}
