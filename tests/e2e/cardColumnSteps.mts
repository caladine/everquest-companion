/**
 * THE CARDS' COLUMNS FOLLOW THE WINDOW ONLY (owner, 2026-12-28, "why does turning on keep higher ranks make this change to
 * larger widths"): on both Best in slot sheets, the Upgrade slider, Keep higher ranks and an open card list other items and
 * leave the columns where they are. Run at the owner's window (1920 px at 125% is 1536 px of page) by bis-sheet.e2e.mts and
 * pets-tab.e2e.mts. The slider and the switch are put back.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { resizeContent } from './bisPackedSteps.mjs'
import { check, countOf, settle } from './appHarness.mjs'

const OWNER_PX = 1536

/** One sheet: its card grid's root and its two controls. */
export interface SheetControls {
  name: string
  root: string
  slider: string
  keep: string
  /** a filter chip that lists other items */
  filter?: string
}

/** The grid's columns as drawn ("396px 396px") and the least card width it asks for. */
const columnsOf = (page: Page, root: string): Promise<string> =>
  page.evaluate((q) => {
    const grid = document.querySelector(`${q} [data-testid="bis-cells"]`)
    return grid === null ? '' : `${getComputedStyle(grid).gridTemplateColumns} (at least ${grid.getAttribute('data-grid-cols-min') ?? '?'})`
  }, root)

export async function stepColumnsKept(app: ElectronApplication, page: Page, s: SheetControls, shoot: (name: string) => Promise<void>): Promise<void> {
  const win = await app.browserWindow(page)
  const [w0, h0] = await win.evaluate((w) => w.getContentSize())
  await resizeContent(app, page, OWNER_PX)
  const slider = page.locator(`${s.slider} input`)
  const was = await slider.inputValue()
  const seen: string[] = []
  const at = async (what: string): Promise<void> => {
    // the sheet follows its controls a moment later
    await page.waitForTimeout(700)
    seen.push(`${what}: ${await columnsOf(page, s.root)}`)
  }
  await at('as found')
  await slider.press('Home', { timeout: 15_000 })
  await at('slider at +0')
  await page.locator(`${s.root} [data-testid="bis-cells"]`).scrollIntoViewIfNeeded()
  await shoot(`columns-${s.name}-keep-off`)
  await page.locator(s.keep).click({ timeout: 15_000 })
  await at('Keep higher ranks on')
  await shoot(`columns-${s.name}-keep-on`)
  await page.locator(`${s.root} [data-testid="bis-cell"]`).first().click({ position: { x: 12, y: 8 } })
  await settle(() => countOf(page, `${s.root} [data-testid="bis-next-row"]`), (n) => n > 0, { timeoutMs: 10_000 })
  await at('a card open')
  await page.locator(`${s.root} [data-testid="bis-cell"]`).first().click({ position: { x: 12, y: 8 } })
  await page.locator(s.keep).click({ timeout: 15_000 })
  if (s.filter !== undefined) {
    await page.locator(s.filter).click({ timeout: 15_000 })
    await at('a filter on')
    await page.locator(s.filter).click({ timeout: 15_000 })
  }
  await slider.press('End', { timeout: 15_000 })
  await at('slider at its end')
  for (let i = 0; i < 40 && (await slider.inputValue()) !== was; i++) await slider.press('ArrowLeft')
  await page.mouse.move(5, 5)
  await at('put back')
  const kinds = new Set(seen.map((t) => t.slice(t.indexOf(': '))))
  check(`${s.name}: the cards keep their columns whatever the slider, Keep higher ranks and an open card do`, kinds.size === 1 && seen[0].includes('px'), seen.join(' | '))
  console.log(`  info ${s.name} at ${String(OWNER_PX)} px: ${seen[0]}`)
  await resizeContent(app, page, w0, h0)
}
