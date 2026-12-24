/**
 * THE WIKI KEY AS A PLAYER MEETS IT, AGAINST THE REAL WIKI (owner, 2026-12-23: "test the app form a user
 * perspective using my key ... what happens for things like wiki copy etc"). NOT a spec: the suite sends the
 * wiki nothing, so this file is not named *.e2e.mts, and it runs only when a person asks for it:
 *
 *   node --import tsx tests/e2e/wiki-key-live.mts --live     (about 15 requests; the key from EQL_WIKI_API_KEY)
 *   node --import tsx tests/e2e/wiki-key-live.mts            (the keyless half only: no request)
 *
 * The newest archived game log over 1 MB (Logs/companion-archive), unpacked into a throwaway install, for real rows; a throwaway userData; a hidden window; the clipboard replaced, so the
 * owner's is untouched. The same Copy clicks without a key, with one, and Test with a wrong one. What the app
 * itself logged (wiki-requests.jsonl) goes into the repo's ledger as one line. Pictures: a wiki-key-live folder in EQ_LIVE_SHOTS.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { ElectronApplication, Locator, Page } from 'playwright-core'
import { flushWikiLedger, recordWikiCall, setWikiRun } from '../../scripts/sources/wikiLedger'
import { readWikiKey } from '../../scripts/sources/wikiKeyEnv'
import { ROOT, buildIfStale, check, countOf, reportRun, settle, waitHydrated } from './appHarness.mjs'
import { launchOnRealInstall, mainWindow, makeUserData, removeUserData } from './appWindow.mjs'
import { exitUnlessRealInstall, realEqRoot } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const LIVE = process.argv.includes('--live')
/** A folder of its own, emptied each run; never the folder EQ_LIVE_SHOTS names. */
const OUT = join(process.env.EQ_LIVE_SHOTS || join(ROOT, 'tests', 'e2e', 'artifacts'), 'wiki-key-live')
const MOB_PAGE = 'Lord Nagafen'
const id = (s: string): string => `[data-testid="${s}"]`
const flat = (s: string): string => s.replace(/\s+/g, ' ').trim()

interface AppLine { feature: string; kind: string; host: string; status: number | null; bytes: number; ms: number; error: boolean }
interface Run { app: ElectronApplication; page: Page; file: string }

const sentSoFar = (r: Run): AppLine[] =>
  existsSync(r.file) ? readFileSync(r.file, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l) as AppLine) : []
const textOf = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText).then(flat).catch(() => '')
const say = (what: string, text: string): void => console.log(`  ${what}: ${text}`)

async function shoot(r: Run, name: string): Promise<void> {
  await r.page.waitForTimeout(400)
  await shootWindow(r.app, r.page, name, OUT)
}

/** Copies land in the app process, never on the machine's clipboard. */
async function takeClipboard(app: ElectronApplication): Promise<boolean> {
  await app.evaluate('globalThis.__name = (f) => f') // tsx wraps an inner function in this helper; the app process has none
  return app.evaluate(({ clipboard }) => {
    const g = globalThis as { liveClip?: string }
    clipboard.writeText = (text: string) => {
      g.liveClip = text
      return Promise.resolve()
    }
    if (clipboard.writeText.toString().includes('liveClip')) void clipboard.writeText('probe')
    return g.liveClip === 'probe'
  })
}
const clip = (app: ElectronApplication): Promise<string> =>
  app.evaluate(() => {
    const g = globalThis as { liveClip?: string }
    const text = g.liveClip ?? ''
    g.liveClip = ''
    return text
  })

async function show(page: Page, pick: string): Promise<void> {
  await page.locator(id('gaps-show')).locator('xpath=..').getByRole('combobox').click()
  await page.getByRole('option', { name: pick, exact: true }).click()
  await page.locator('[role="listbox"]').waitFor({ state: 'detached' })
}

async function openGaps(page: Page, domain: string, pick: string): Promise<number> {
  await page.click(id('nav-gaps'), { timeout: 15_000 })
  await page.click(`${id('gaps-domain')} button[value="${domain}"]`, { timeout: 15_000 })
  await show(page, pick)
  return settle(() => countOf(page, id('gaps-row')), (n) => n > 0, { timeoutMs: 15_000 })
}

/** The first drawn row whose Copy and editor buttons say `copy` and `editor`. */
async function rowWith(page: Page, copy: string, editor: string): Promise<Locator | null> {
  const row = page
    .locator(id('gaps-row'))
    .filter({ has: page.locator(`${id('gaps-copy-page-icon')}[aria-label="${copy}"]`) })
    .filter({ has: page.locator(`${id('gaps-wiki-create-icon')}[aria-label="${editor}"]`) })
    .first()
  return (await row.count()) > 0 ? row : null
}

/** What one Copy came to, printed and judged. */
function report(label: string, tag: string, { name, seen, got, asked }: { name: string; seen: string; got: string; asked: AppLine[] }): void {
  say(label, `"${name}" | requests ${String(asked.length)} ${asked.map((a) => `${a.feature} ${a.kind} ${String(a.status)}`).join('; ')}`)
  if (seen !== '') say('   says', seen.slice(0, 420))
  say('   clipboard', got === '' ? 'nothing' : `${String(got.length)} characters, ${String(got.split('\n').length)} lines: ${flat(got).slice(0, 160)}`)
  if (tag === 'nokey') check(`${label}: no request`, asked.length === 0)
  else check(`${label}: every request was answered 200`, asked.length > 0 && asked.every((a) => a.status === 200))
}

/** One Copy click and everything the player sees and gets from it. `kind`: the dialog it opens, if any. */
async function copyRow(r: Run, c: { domain: string; editor: string; kind?: 'mob' | 'quest' }, tag: string): Promise<void> {
  const label = `${tag}, ${c.domain} (${c.editor})`
  await openGaps(r.page, c.domain, c.editor === 'Create page' ? 'New pages' : 'Updates')
  const row = await rowWith(r.page, 'Copy wiki page', c.editor)
  if (row === null) {
    const drawn = await r.page.locator(id('gaps-row')).evaluateAll((els) => els.slice(0, 12).map((el) => `${(el as HTMLElement).innerText.replace(/\s+/g, ' ').slice(0, 70)} [${[...el.querySelectorAll('[data-testid="gaps-copy-page-icon"],[data-testid="gaps-wiki-create-icon"]')].map((b) => b.getAttribute('aria-label')).join(' / ')}]`))
    for (const d of drawn) say('   row', d)
    say(label, 'no such row in this log')
    return
  }
  const name = flat(await row.locator(id('gaps-row-name')).innerText())
  const before = sentSoFar(r).length
  await clip(r.app)
  await row.locator(id('gaps-copy-page-icon')).evaluate((el) => (el as HTMLElement).click()) // the row may be drawn just past the window's edge
  let seen = ''
  if (c.kind !== undefined) {
    seen = await settle(() => textOf(r.page, id(`${c.kind ?? ''}-copy-lead`)), (t) => t !== '', { timeoutMs: 40_000 })
    await shoot(r, `${tag}-${c.domain}-${c.editor.split(' ')[0].toLowerCase()}`)
    check(`${label}: the dialog answers`, seen !== '', name)
  } else {
    await r.page.waitForTimeout(tag === 'key' ? 6000 : 1500) // the lookup runs behind the copy, with no sign of its end
    await shoot(r, `${tag}-${c.domain}`)
  }
  let got = await clip(r.app)
  if (c.kind === 'quest' && got === '' && (await r.page.locator(id('quest-copy-copy')).isEnabled())) {
    await r.page.click(id('quest-copy-copy'))
    got = await settle(() => clip(r.app), (t) => t !== '', { timeoutMs: 5000 })
  }
  const asked = sentSoFar(r).slice(before)
  report(label, tag, { name, seen, got, asked })
  if (c.kind !== undefined) await r.page.locator('[role="dialog"]').getByRole('button', { name: 'Close', exact: true }).click()
}

const COPIES: { domain: string; editor: string; kind?: 'mob' | 'quest' }[] = [
  { domain: 'item', editor: 'Create page' },
  { domain: 'mob', editor: 'Edit page', kind: 'mob' },
  { domain: 'mob', editor: 'Create page', kind: 'mob' },
  { domain: 'quest', editor: 'Edit page', kind: 'quest' },
  { domain: 'quest', editor: 'Create page', kind: 'quest' }
]

async function dropNumbers(r: Run, tag: string): Promise<void> {
  const { page } = r
  await page.click(id('nav-mobs'), { timeout: 15_000 })
  await page.fill(id('mobs-search'), MOB_PAGE)
  await page.locator(id('mobs-result-row'), { hasText: MOB_PAGE }).first().click({ timeout: 20_000 })
  await page.waitForSelector(`${id('mob-wiki-drops-off')},${id('mob-wiki-drops-missed')},${id('mob-wiki-drops-total')}`, { timeout: 20_000 })
  const off = page.locator(`${id('mob-wiki-drops-off')} [role="button"]`)
  if ((await off.count()) > 0) await off.click()
  const wanted = tag === 'key' ? 'mob-wiki-drops-total' : 'mob-wiki-drops-missed'
  const line = await settle(() => textOf(page, id(wanted)), (t) => t !== '', { timeoutMs: 20_000 })
  check(`${tag}, ${MOB_PAGE}: the drops line`, line !== '', line)
  await shoot(r, `${tag}-drops`)
}

/** Paste a key, Save, Test; what the message says. */
async function saveAndTest(r: Run, key: string, name: string): Promise<string> {
  const { page } = r
  await page.click(id('nav-whatsnew'), { timeout: 15_000 })
  await page.click(id('whats-new-notice-open-wiki-key-2026-12'), { timeout: 20_000 })
  await page.waitForSelector(id('pref-wiki-key'), { timeout: 20_000 })
  await page.fill(id('wiki-key-input'), key)
  await page.click(id('wiki-key-save'))
  await settle(() => textOf(page, id('wiki-key-message')), (t) => t !== '', { timeoutMs: 10_000 })
  const before = sentSoFar(r).length
  await page.click(id('wiki-key-test'))
  await settle(() => Promise.resolve(sentSoFar(r).length), (n) => n > before, { timeoutMs: 30_000 })
  await page.waitForTimeout(500)
  await shoot(r, name)
  const state = await page.$eval(id('wiki-key-state'), (el) => el.getAttribute('data-state') ?? '')
  return `${state}: ${await textOf(page, id('wiki-key-message'))}`
}

async function walk(r: Run, key: string | null): Promise<void> {
  if (!check("the machine's clipboard is out of reach", await takeClipboard(r.app))) return
  for (const c of COPIES) await copyRow(r, c, 'nokey')
  await dropNumbers(r, 'nokey')
  check('without a key the app sent nothing', sentSoFar(r).length === 0)
  if (key === null) return
  const good = await saveAndTest(r, key, 'key-test')
  check('Test accepts the key', good.startsWith('accepted'), good)
  for (const c of COPIES) await copyRow(r, c, 'key')
  await dropNumbers(r, 'key')
  say('a wrong key, Test', await saveAndTest(r, 'eql1_not-a-real-key', 'wrong-key-test'))
}

/** The app's own request log, as this run's line in the repo's ledger. */
function intoLedger(lines: AppLine[]): void {
  setWikiRun('wiki-key-live.mts', "owner asked: the app as a player uses it, with the owner's key")
  for (const l of lines) recordWikiCall({ kind: `${l.feature}: ${l.kind}`, host: l.host, status: l.status, bytes: l.bytes, ms: l.ms, retry: false, error: l.error })
  flushWikiLedger()
}

/** A throwaway install holding the newest archived log worth reading. The game's own folder is only read. */
function stageArchive(): string {
  const dir = join(realEqRoot() ?? '', 'Logs', 'companion-archive')
  const last = (f: string): string => /_to_(\d{4}-\d\d-\d\d)/.exec(f)?.[1] ?? ''
  const names = existsSync(dir) ? readdirSync(dir).filter((f) => /^eqlog_.*\.log\.gz$/.test(f) && statSync(join(dir, f)).size > 1_000_000) : []
  const newest = names.sort((a, b) => last(b).localeCompare(last(a)))[0]
  if (newest === undefined) throw new Error(`no archived log over 1 MB in ${dir}`)
  const install = mkdtempSync(join(tmpdir(), 'eqc-wiki-live-'))
  mkdirSync(join(install, 'Logs'))
  writeFileSync(join(install, 'Logs', newest.replace(/_\d{4}-.*$/, '.txt')), gunzipSync(readFileSync(join(dir, newest))))
  return install
}

async function main(): Promise<void> {
  exitUnlessRealInstall('wiki-key-live')
  const key = LIVE ? readWikiKey() : null
  if (LIVE && key === null) throw new Error('EQL_WIKI_API_KEY is not set')
  buildIfStale()
  rmSync(OUT, { recursive: true, force: true })
  const userData = makeUserData()
  const installDir = stageArchive()
  const file = join(userData, 'wiki-requests.jsonl')
  try {
    const launched = await launchOnRealInstall({ userData, installDir }, 'wiki-key-live')
    try {
      const page = await mainWindow(launched.app)
      await waitHydrated(page)
      await walk({ app: launched.app, page, file }, key)
    } finally {
      await launched.close()
    }
  } catch (err) {
    check('the walk ran to completion', false, String(err).replaceAll(key ?? '\0', '[wiki key]'))
  } finally {
    intoLedger(sentSoFar({ file } as Run))
    await removeUserData(userData)
    rmSync(installDir, { recursive: true, force: true })
  }
  reportRun()
}

void main()
