/**
 * PICTURES OF THE SAME SCREENS ON EVERY PLATFORM, to set side by side (Linux and Mac plan, 2026-12-22: the owner adopted
 * the Selawik UI font for Linux and wants to see it beside Windows' Segoe UI). It asserts no pixels: it opens each screen,
 * checks the screen is there, and saves a full-window PNG named `<screen>-<platform>.png` (platform = process.platform).
 *
 * The window is the same content size on every platform (1280 x 800), on one fixture (the combat log, a looted Bone Chips),
 * so the only difference between two pictures of one screen is the platform. Screens: the Gear table, the Bone Chips item
 * page, the Combat dashboard.
 *
 * Folder: `EQ_COMPARE_SHOTS_DIR`, else `tests/e2e/artifacts/compare-shots/` (ignored by git). It runs in the normal e2e
 * pass too (one launch, three pictures, no real window drawn: capturePage on the hidden window). CI's Linux e2e job keeps
 * the folder as the `linux-compare-shots` artifact; scripts/community/wsl-linux-test.sh's `shots` step runs it in WSL.
 *
 * Run: `npm run test:e2e -- linux-compare-shots`.
 */
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { ROOT, buildIfStale, check, countOf, dumpArtifacts, failures, note, reportRun, settle } from './appHarness.mjs'
import { mainWindow, resizeMainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture, stamp } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const id = (s: string): string => `[data-testid="${s}"]`
const SIZE = { width: 1280, height: 800 }
const OUT = process.env.EQ_COMPARE_SHOTS_DIR || join(ROOT, 'tests', 'e2e', 'artifacts', 'compare-shots')
const ITEM = 'Bone Chips'

const LINES = [
  'You have entered Crushbone.',
  `--You have looted a ${ITEM} from an orc pawn corpse.--`,
  `--You have looted a ${ITEM} from a decaying skeleton corpse.--`,
  '--You have looted a Ruby from an orc pawn corpse.--'
]

const until = (page: Page, sel: string, min = 1): Promise<number> => settle(() => countOf(page, sel), (n) => n >= min, { timeoutMs: 30_000 })

/** Let fonts, lazy lists and charts finish before the picture. The font wait is capped: under Xvfb `page.screenshot`'s own
 *  wait for fonts was seen to hang (plan, "Known Linux and Mac test reds"). */
async function quiet(page: Page): Promise<void> {
  await page.evaluate(() => Promise.race([document.fonts.ready.then(() => undefined), new Promise<void>((r) => setTimeout(r, 5000))]))
  await page.waitForTimeout(800)
}

async function shoot(app: ElectronApplication, page: Page, screen: string): Promise<void> {
  await quiet(page)
  await shootWindow(app, page, `${screen}-${process.platform}`, OUT)
  const file = join(OUT, `${screen}-${process.platform}.png`)
  check(`${screen}: picture saved`, existsSync(file), file)
}

async function gear(app: ElectronApplication, page: Page): Promise<void> {
  await page.click(id('nav-gear'), { timeout: 60_000 })
  await page.click(id('tab-gear'), { timeout: 30_000 })
  check('gear: the table has rows', (await until(page, id('gear-row'))) > 0)
  await shoot(app, page, 'gear')
}

async function itemPage(app: ElectronApplication, page: Page): Promise<void> {
  await page.click(id('nav-loot'), { timeout: 30_000 })
  await page.locator(id('loot-item-name'), { hasText: ITEM }).first().click({ timeout: 30_000 })
  await page.waitForSelector(id('loot-detail'), { timeout: 20_000 })
  check('item: the Bone Chips page is open', (await until(page, id('item-uses'))) === 1)
  await shoot(app, page, 'item-bone-chips')
}

async function combat(app: ElectronApplication, page: Page): Promise<void> {
  await page.click(id('nav-combat'), { timeout: 30_000 })
  check('combat: the dashboard is open', (await until(page, id('segment-select'))) > 0)
  await shoot(app, page, 'combat')
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-combat.log')
  const start = Date.now() - LINES.length * 1000
  appendFileSync(log.logPath, `${LINES.map((l, i) => `${stamp(new Date(start + i * 1000))} ${l}`).join('\n')}\n`)
  const run = await launchOnFixture(log)
  try {
    const page = await mainWindow(run.app)
    check('the window takes the shared size', await resizeMainWindow(run.app, page, SIZE))
    await gear(run.app, page)
    await itemPage(run.app, page)
    await combat(run.app, page)
    note(`pictures in ${OUT}`)
    if (failures.length) await dumpArtifacts(page, 'linux-compare-shots-FAIL')
  } finally {
    await run.close()
    await log.dispose()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
