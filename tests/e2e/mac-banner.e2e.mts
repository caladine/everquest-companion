/**
 * Headless Electron spec for the Mac build's "Experimental" banner (owner, 2026-12-29).
 *
 * This machine is no Mac. First the window as it is: no banner. Then the page is loaded again with a Mac's user agent,
 * which is all the renderer reads (lib/hostPlatform.ts), and main is made to answer with a version that has the banner
 * (shared/macBanner.ts), then with the next one. Nothing in the product knows of this test.
 *
 * Run: `npm run test:e2e -- mac-banner`. `EQ_E2E_SHOTS=<folder>` keeps pictures.
 */
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, resizeMainWindow } from './appWindow.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { launchOnFixture } from './logFixture.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { shootWindow } from './windowShot.mjs'

const BANNER = '[data-testid="mac-experimental-banner"]'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Electron/45.0.0 Safari/537.36'
const TABS = ['overview', 'combat', 'loot', 'overlays', 'preferences']

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-leveling.log')
  const page = await mainWindow(app)
  try {
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    check('no banner on this machine, which is no Mac', (await countOf(page, BANNER)) === 0)
    await shootWindow(app, page, 'mac-banner-0-not-a-mac')

    // Text, not a function: tsx adds a helper to a function that the page does not have.
    const answerVersion = (version: string): Promise<void> =>
      app.evaluate(({ ipcMain }, v) => {
        ipcMain.removeHandler('app:getVersion')
        ipcMain.handle('app:getVersion', () => v)
      }, version)
    await answerVersion('0.1.91')
    await page.addInitScript({ content: `Object.defineProperty(navigator, 'userAgent', { get: () => ${JSON.stringify(MAC)} })` })
    await page.reload()
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    check('the banner shows on a Mac', (await settle(() => countOf(page, BANNER), (n) => n === 1, { timeoutMs: 20_000 })) === 1)
    const words = (await page.innerText(BANNER).catch(() => '')).trim()
    check('with its words', words === "Experimental: please report Mac issues. kaltinril doesn't have a Mac to test with.", words)
    const href = await page.getAttribute(`${BANNER} a`, 'href')
    check('and a link to the issues page', href === 'https://github.com/kaltinril/everquest-companion/issues', String(href))

    for (const tab of TABS) {
      await page.click(`[data-testid="nav-${tab}"]`)
      await settle(() => page.$eval(`[data-testid="nav-${tab}"]`, (el) => el.classList.contains('Mui-selected')), (on) => on, { timeoutMs: 10_000 })
      const box = await page.locator(BANNER).boundingBox()
      const content = await page.locator('[data-testid="app-content"]').boundingBox()
      const above = box !== null && content !== null && box.height > 0 && box.y + box.height <= content.y + 1
      check(`it stays above the page on ${tab}`, above, `${JSON.stringify(box)} / ${JSON.stringify(content)}`)
    }
    await page.click('[data-testid="nav-overview"]')
    await shootWindow(app, page, 'mac-banner-1-wide')

    check('the window goes to 900 x 600', await resizeMainWindow(app, page, { width: 900, height: 600 }))
    const slim = await page.locator(BANNER).boundingBox()
    check('one line at 900 px', slim !== null && slim.height <= 32, JSON.stringify(slim))
    await expectNoBrokenWords(page, BANNER, 'the Mac banner at 900 px')
    await expectNoSidewaysScroll(page, ['[data-testid="app-content"]'], 'the page under the Mac banner')
    await shootWindow(app, page, 'mac-banner-2-900')

    await answerVersion('0.1.92')
    await page.reload()
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    // The sidebar names the version once main has answered, so by then the banner would be there too.
    const named = await settle(() => page.evaluate(() => document.body.innerText.includes('0.1.92')), (v) => v, { timeoutMs: 20_000 })
    check('the next version has no banner on a Mac', named && (await countOf(page, BANNER)) === 0)
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'mac-banner')
    await close()
  }
  reportRun()
}

void main()
