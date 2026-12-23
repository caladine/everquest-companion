/**
 * COPY WHERE THE WIKI AND THE LOG DISAGREE, in the real app (owner, 2026-12-23: "if we have new verifiable data that
 * contradicts the wiki even an empty field may need an update"). What fills and what does not is
 * tests/gapPageMerge.test.mts; this proves the clicks: a `?` is filled, a stated level is shown beside the player's,
 * "Use yours" puts it in the copied page and "Keep the wiki's" takes it out again.
 *
 * NOTHING IS SENT TO THE WIKI, and the machine's clipboard is not touched: the app process gets a `fetch` that
 * answers one made-up page and a clipboard that keeps the text, before any click. The key is made up.
 *
 * Run: `npm run test:e2e -- gaps-copy-differs`
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle, waitHydrated } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const id = (s: string): string => `[data-testid="${s}"]`
/** An invented mob: the app's own data has no page for it, the pretend wiki does. */
const MOB = 'Testing Wayfarer'
const CON = `${MOB} regards you as an ally -- You could probably win this fight. (Lvl: 12)`
const page = (level: string): string => `{{Namedmobpage\n\n| name              = ${MOB}\n| race              = Human\n| level             = ${level}\n\n| zone              = [[Toxxulia Forest]]\n\n| description = Its own words.\n\n}}\n`

const textOf = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ')).catch(() => '')

/** The app process's fetch and clipboard, replaced. `level` is what the pretend page states. */
async function pretend(app: ElectronApplication, level: string): Promise<boolean> {
  await app.evaluate('globalThis.__name = (f) => f') // tsx wraps an inner function in this helper; the app process has none
  return app.evaluate(
    ({ clipboard }, a) => {
      const g = globalThis as { liveClip?: string; sentAs?: string }
      globalThis.fetch = (input, init) => {
        g.sentAs = new Headers(init?.headers).get('User-Agent') ?? ''
        const asked = new URL(String(input)).searchParams
        const body = asked.get('list') === 'search' ? { query: { search: [{ title: a.title }] } } : { parse: { title: a.title, wikitext: a.text } }
        return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'X-EQL-App-Key-Status': 'accepted' } }))
      }
      clipboard.writeText = (text: string) => {
        g.liveClip = text
        return Promise.resolve()
      }
      void clipboard.writeText('probe')
      return g.liveClip === 'probe'
    },
    { title: MOB, text: page(level) }
  )
}
const clip = (app: ElectronApplication): Promise<string> => app.evaluate(() => (globalThis as { liveClip?: string }).liveClip ?? '')
const levelOn = (text: string): string => /\| level\s*=\s*(.*)/.exec(text)?.[1].trim() ?? 'none'
const levelNow = (app: ElectronApplication, want: string): Promise<string> => settle(async () => levelOn(await clip(app)), (l) => l === want, { timeoutMs: 15_000 })

async function copyMob(page: Page): Promise<void> {
  await page.click(id('nav-whatsnew'), { timeout: 15_000 })
  await page.click(id('whats-new-notice-open-wiki-key-2026-12'), { timeout: 20_000 })
  await page.fill(id('wiki-key-input'), 'made-up-e2e-key-000111222333')
  await page.click(id('wiki-key-save'))
  await page.waitForSelector(`${id('wiki-key-state')}[data-state="saved"]`, { timeout: 10_000 })
  await page.click(id('nav-gaps'))
  await page.click(`${id('gaps-domain')} button[value="mob"]`, { timeout: 15_000 })
  await page.fill(id('gaps-search'), MOB)
  await settle(() => countOf(page, id('gaps-row')), (n) => n === 1, { timeoutMs: 60_000 })
  await page.click(id('gaps-copy-page-icon'))
  await page.waitForSelector(id('mob-copy-lead'), { timeout: 20_000 })
}

/** One launch on a page stating `level`, the Copy pressed, then `step`. */
async function onPage(level: string, step: (app: ElectronApplication, page: Page) => Promise<void>): Promise<void> {
  const log = stageFixture('e2e-toast.log')
  const userData = makeUserData()
  try {
    const run = await launchOnFixture(log, { userData })
    const win = await mainWindow(run.app)
    try {
      await waitHydrated(win)
      if (!check(`(${level}) the wiki and the clipboard are pretend`, await pretend(run.app, level))) return
      log.append('You have entered Toxxulia Forest.', CON, CON, CON)
      await copyMob(win)
      await step(run.app, win)
      if (failures.length > 0) await dumpArtifacts(win, 'gaps-copy-differs')
    } finally {
      await run.close()
    }
  } catch (err) {
    check(`(${level}) the spec ran to completion`, false, String(err))
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
}

async function main(): Promise<void> {
  buildIfStale()
  await Promise.all([
    onPage('?', async (app, win) => {
      check('a `?` is filled from the log', (await levelNow(app, '12')) === '12', await textOf(win, id('mob-copy-lead')))
      const sentAs = await app.evaluate(() => (globalThis as { sentAs?: string }).sentAs ?? '')
      check('the wiki is told our own name', sentAs.startsWith('eql-companion-community/dev ('), sentAs)
      check('…and nothing is asked of the player about it', (await countOf(win, id('mob-copy-differ'))) === 0)
    }),
    onPage('30 - 32', async (app, win) => {
      check("a stated level stays the wiki's", (await levelNow(app, '30 - 32')) === '30 - 32')
      const row = await textOf(win, id('mob-copy-differ'))
      check('both values are shown', row.includes('Wiki: 30 - 32') && row.includes('Yours: 12'), row)
      await win.click(id('mob-copy-use'))
      check('"Use yours" copies the page again, a named one\'s level replaced', (await levelNow(app, '12')) === '12')
      check('…and only that field moved', (await clip(app)).includes('Its own words.') && (await textOf(win, id('mob-copy-lead'))).includes('Changed to yours: level'))
      await shootWindow(app, win, 'copy-differs')
      await win.click(id('mob-copy-use'))
      check("\"Keep the wiki's\" puts it back", (await levelNow(app, '30 - 32')) === '30 - 32')
    })
  ])
  reportRun()
}

void main()
