// whatsNewPage.test.mts - the sidebar's What's new page (owner, 2026-12-23: "I think we need a
// dedicated what's new page on the side not just hidden in prefences"; src/shared/whatsNewPage.ts).
// The unread mark and the standing notices as pure rules, then the session store that holds them,
// then source pins for the wiring. The rendered page is tests/e2e/whats-new.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  STANDING_NOTICES,
  WHATS_NEW_READ_KEY,
  hiddenNoticeCount,
  parseWhatsNewRead,
  readNotices,
  seedRelease,
  shownNotices,
  whatsNewUnread,
  type StandingNotice
} from '../src/shared/whatsNewPage'
import { WIKI_KEY_SECTION } from '../src/shared/wikiKey'
import { hiddenRows, landingView, readHiddenTabs, rowShow } from '../src/shared/navHidden'

const src = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const NAV = src('../src/renderer/src/components/NavDrawer.tsx')
const VIEWS = src('../src/renderer/src/appViews.ts')
const APP = src('../src/renderer/src/App.tsx')

const N = (id: string): StandingNotice => ({ id, title: id, lines: [id] })
const TWO = [N('b'), N('a')]
const none = parseWhatsNewRead(null)

// ---- the notices ---------------------------------------------------------------------------------

test('every notice has its own id, a title and something to read', () => {
  assert.equal(new Set(STANDING_NOTICES.map((n) => n.id)).size, STANDING_NOTICES.length)
  for (const n of STANDING_NOTICES) assert.ok(n.title !== '' && n.lines.length > 0, n.id)
})

test('the wiki key notice says first that no account is needed, then the date, what each way gives, and opens the key section', () => {
  const n = STANDING_NOTICES.find((x) => x.id === 'wiki-key-2026-12')
  assert.ok(n)
  // owner, 2026-12-26: the first wording "makes it sound like an account is used for normal operations of my app"
  assert.match(n.title, /do not need a wiki account or key/)
  const text = n.lines.join(' ')
  assert.match(text, /optional extra changes on December 31/)
  assert.match(text, /Copy on the Wiki Gaps tab needs a free key from the wiki to read the live page/)
  assert.match(text, /Without a key, Copy and the wiki's drop numbers use the wiki data shipped with the app/)
  assert.match(text, /Bot password is separate/)
  assert.match(n.action?.label ?? '', /optional/)
  assert.equal(n.action?.prefsSection, WIKI_KEY_SECTION)
})

test('the stored record is read forgivingly', () => {
  for (const raw of [null, '', 'junk', '[]', '3', '{"release":7,"notices":"a","hidden":null}']) {
    assert.deepEqual(parseWhatsNewRead(raw), { release: null, notices: [], hidden: [] }, String(raw))
  }
  const read = { release: '0.1.84', notices: ['a'], hidden: ['b'] }
  assert.deepEqual(parseWhatsNewRead(JSON.stringify(read)), read)
})

test('a hidden notice is not drawn and is counted, so it can come back', () => {
  const read = { ...none, hidden: ['a', 'gone'] }
  assert.deepEqual(shownNotices(read, TWO).map((n) => n.id), ['b'])
  assert.equal(hiddenNoticeCount(read, TWO), 1, 'a retired id is not counted')
})

// ---- the unread mark -----------------------------------------------------------------------------

test('a notice counts toward the mark once: until it is read, or hidden unread', () => {
  const at = { version: '0.1.84', originalNew: false }
  const start = seedRelease(none, '0.1.84')
  assert.equal(whatsNewUnread(start, at, TWO), true)
  const read = readNotices(start, TWO)
  assert.equal(whatsNewUnread(read, at, TWO), false)
  assert.equal(readNotices(read, TWO), read, 'nothing left to write')
  assert.equal(whatsNewUnread({ ...start, hidden: ['a', 'b'] }, at, TWO), false)
  assert.equal(whatsNewUnread(read, at, [N('c'), ...TWO]), true, 'a later notice marks it again')
  assert.equal(whatsNewUnread({ ...read, hidden: [] }, at, TWO), false, 'shown again is still read')
})

test('a new release marks the row; the first launch, the same version and a downgrade do not', () => {
  const unread = (release: string | null, version: string | null): boolean =>
    whatsNewUnread({ ...none, release }, { version, originalNew: false }, [])
  assert.equal(unread('0.1.84', '0.1.85'), true)
  assert.equal(unread('0.1.9', '0.1.84'), true, 'numeric, not lexical')
  assert.equal(unread('0.1.84', '0.1.84'), false)
  assert.equal(unread('0.1.85', '0.1.84'), false)
  assert.equal(unread('0.1.84', null), false, 'main has not answered')
  assert.equal(seedRelease(none, '0.1.84').release, '0.1.84', 'a first launch starts at its own version')
  assert.equal(seedRelease({ ...none, release: '0.1.80' }, '0.1.84').release, '0.1.80', 'and only a first one')
})

test('the original app\'s own "new since last seen" still marks the row', () => {
  assert.equal(whatsNewUnread(none, { version: null, originalNew: true }, []), true)
})

test('the store keeps what was read and hidden, and gives a hidden notice back', async () => {
  const kept = new Map<string, string>()
  const g = globalThis as unknown as { localStorage?: unknown }
  const before = Object.getOwnPropertyDescriptor(g, 'localStorage')
  Object.defineProperty(g, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
  })
  try {
    const session = await import('../src/renderer/src/features/whatsnew/session')
    const stored = (): unknown => JSON.parse(kept.get(WHATS_NEW_READ_KEY) ?? 'null')
    const all = STANDING_NOTICES.map((n) => n.id)
    session.markNoticesRead()
    assert.deepEqual(stored(), { release: null, notices: all, hidden: [] })
    session.hideNotice(all[0]!)
    session.hideNotice(all[0]!)
    assert.deepEqual(stored(), { release: null, notices: all, hidden: [all[0]] })
    session.showHiddenNotices()
    assert.deepEqual(stored(), { release: null, notices: all, hidden: [] })
  } finally {
    if (before) Object.defineProperty(g, 'localStorage', before)
    else delete g.localStorage
  }
})

// ---- the row -------------------------------------------------------------------------------------

test('the row sits at the foot, over the GitHub link and Preferences, and can be hidden', () => {
  assert.match(NAV, /const WHATS_NEW: NavRow = \{ view: 'whatsnew', icon: <NewReleasesIcon \/>, badge: <WhatsNewNavDot \/> \}/)
  const foot = NAV.slice(NAV.indexOf('function NavFoot('), NAV.indexOf('export default function NavDrawer'))
  const at = ['<NavHiddenFoot', 'row={WHATS_NEW}', 'nav-feedback', 'row={PREFERENCES}', '<UpdateChip'].map((s) => foot.indexOf(s))
  assert.ok(at.every((i) => i > 0), at.join(','))
  assert.deepEqual(at, [...at].sort((a, b) => a - b))
  assert.match(foot, /row=\{WHATS_NEW\}[^>]*hide=\{hide\}/)
  assert.match(NAV, /heading: 'Bottom of the menu', rows: \[WHATS_NEW\]/, 'Preferences and "Show hidden" list it')
})

test('a hidden-tabs list saved before the row existed keeps its tabs hidden and shows the new row', () => {
  const rows = [{ view: 'overview' }, { view: 'maps' }, { view: 'quests' }, { view: 'whatsnew' }]
  const saved = readHiddenTabs('["quests","maps"]')
  assert.deepEqual(rows.filter((r) => rowShow(r, saved, 'overview') === 'shown').map((r) => r.view), ['overview', 'whatsnew'])
  assert.deepEqual(hiddenRows(rows, saved).map((r) => r.view), ['maps', 'quests'])
  assert.equal(landingView('whatsnew', rows, saved, 'overview'), 'whatsnew', 'reopened on launch like any tab')
  assert.equal(rowShow({ view: 'whatsnew' }, ['whatsnew'], 'whatsnew'), 'current', 'hidden, opened by the chip')
})

test('the page is a view a launch can reopen, drawn before the screen that needs a character', () => {
  assert.match(VIEWS, /whatsnew: "What's new",/)
  const known = VIEWS.slice(VIEWS.indexOf('const KNOWN_VIEWS'), VIEWS.indexOf('export function loadStoredView'))
  assert.match(known, /'whatsnew',/)
  assert.match(APP, /const WhatsNewView = lazyView\(/)
  const content = APP.slice(APP.indexOf('function ViewContent('))
  const page = content.indexOf("if (view === 'whatsnew') return <WhatsNewView onOpenPrefs={openSection} />")
  assert.ok(page > 0 && page < content.indexOf('if (!hasCharacters)'))
})

test('the version icon, the teaser and the Version row all open the page', () => {
  assert.match(NAV, /<UpdateChip rail=\{rail\} onWhatsNew=\{\(\) => onSelect\('whatsnew'\)\} \/>/)
  assert.match(APP, /<WhatsNewTeaser onOpen=\{\(\) => onSelect\('whatsnew'\)\} \/>/)
  assert.match(APP, /const onOpenWhatsNew = useCallback\(\(\) => selectView\('whatsnew'\), \[selectView\]\)/)
  assert.match(APP, /<PreferencesView [^>]*onWhatsNew=\{onOpenWhatsNew\} \/>/)
  assert.doesNotMatch(APP + NAV, /openSection\('whatsnew'\)/)
})

test('the page and the Preferences section draw the one panel', () => {
  assert.match(src('../src/renderer/src/features/whatsnew/WhatsNewView.tsx'), /<WhatsNewPanel \/>/)
  assert.match(src('../src/renderer/src/features/whatsnew/WhatsNewPanel.tsx'), /content: <WhatsNewPanel \/>/)
  assert.match(src('../src/renderer/src/features/preferences/PreferencesView.tsx'), /^ {4}whatsNewSection\(\),$/m)
})

test('the mark does not pull the release notes into the startup chunk', () => {
  for (const f of ['features/whatsnew/session.ts', 'features/whatsnew/WhatsNewNavDot.tsx']) {
    assert.doesNotMatch(src(`../src/renderer/src/${f}`), /^import \{[^}]*\} from '(@shared\/(r|communityR)eleaseNotes|\.\/WhatsNewPanel)'/m, f)
  }
  assert.doesNotMatch(src('../src/shared/whatsNewPage.ts'), /from '\.\/(r|communityR)eleaseNotes'/)
})
