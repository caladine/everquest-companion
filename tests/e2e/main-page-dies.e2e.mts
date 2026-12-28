/**
 * Headless Electron spec: the main window's page dies, for real.
 *
 * It plays every alert sound and voice. One death is reloaded without a word. A second within a minute used to leave it
 * dead for the rest of the session with nothing said: now the player is asked, and Reload brings it back. It is never
 * reloaded by itself again inside that minute, so a page that keeps dying is no loop.
 *
 * The box is a system one, so the spec answers it in main: nothing may appear on the desktop of a test run.
 *
 * Run: `npm run test:e2e -- main-page-dies`.
 */
import type { ElectronApplication } from 'playwright-core'
import { buildIfStale, check, reportRun, settle, sleep } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'

interface Boxes {
  asked: { message: string; detail: string; buttons: string[] }[]
  answer: ((r: { response: number }) => void) | null
}

/** Every message box main asks for is kept here, open until the spec answers it. */
function holdBoxes(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ dialog }) => {
    const held: Boxes = { asked: [], answer: null }
    ;(globalThis as unknown as { __boxes: Boxes }).__boxes = held
    dialog.showMessageBox = ((...args: unknown[]) => {
      held.asked.push(args[args.length - 1] as Boxes['asked'][number])
      return new Promise((resolve) => {
        held.answer = resolve as Boxes['answer']
      })
    }) as unknown as typeof dialog.showMessageBox
  })
}

const boxes = (app: ElectronApplication): Promise<Boxes['asked']> =>
  app.evaluate(() => (globalThis as unknown as { __boxes: Boxes }).__boxes.asked)

const press = (app: ElectronApplication, button: number): Promise<void> =>
  app.evaluate((_e, response) => {
    ;(globalThis as unknown as { __boxes: Boxes }).__boxes.answer?.({ response })
  }, button)

/** The main window's page, asked through main: Playwright loses a page whose process died. */
function alive(app: ElectronApplication): Promise<boolean> {
  return app
    .evaluate(async ({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => /index\.html(?!.*kind=)/.test(x.webContents.getURL()))
      if (!w || w.webContents.isCrashed()) return false
      const drawn: unknown = await w.webContents.executeJavaScript(`document.querySelector('[data-testid="nav-preferences"]') !== null`)
      return drawn === true
    })
    .catch(() => false)
}

function crash(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().find((x) => /index\.html(?!.*kind=)/.test(x.webContents.getURL()))?.webContents.forcefullyCrashRenderer()
  })
}

const back = (app: ElectronApplication): Promise<boolean> => settle(() => alive(app), (up) => up, { timeoutMs: 60_000 })
const askedTimes = (app: ElectronApplication, n: number): Promise<Boxes['asked']> =>
  settle(() => boxes(app), (b) => b.length >= n, { timeoutMs: 20_000 })

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-overlay.log')
  try {
    await (await mainWindow(app)).waitForSelector('[data-testid="nav-preferences"]', { timeout: 60_000 })
    await holdBoxes(app)

    await crash(app)
    check('the page died once: it is loaded again by itself', await back(app))
    check('…and nothing is asked', (await boxes(app)).length === 0)

    await crash(app)
    const asked = await askedTimes(app, 1)
    check('a second death within a minute tells the player', asked.length === 1, JSON.stringify(asked))
    check('…saying the alert sounds are off', /Alert sounds and voices are off/.test(asked[0]?.detail ?? ''), asked[0]?.detail)
    // An absence has no condition to wait for: a self-made reload starts at once, so two seconds is long.
    await sleep(2_000)
    check('…and it is not reloaded until they answer', !(await alive(app)))

    await press(app, 0)
    check('Reload brings the page back', await back(app))

    await crash(app)
    check('a page that dies again is asked about again, not reloaded for ever', (await askedTimes(app, 2)).length === 2)
    await press(app, 0)
    check('…and Reload still works', await back(app))
  } finally {
    await close()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  process.exitCode = 1
})
