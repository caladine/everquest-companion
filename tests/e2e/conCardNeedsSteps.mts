/**
 * conCardNeedsSteps.mts — NEEDED FROM THIS MOB (2026-12-22 user-asks scan, candidate 6; owner: "Queue it all
 * and do it all"). Next door for the reason the chip, link and star steps are: con-card.e2e.mts sits at the
 * factoring ceiling, and the rule is SPLIT, never ratchet. Read that spec's header first.
 *
 * WHY ONLY THE REAL APP CAN SHOW IT: the answer crosses three windows. The app window holds the plans (here
 * the wish list, written through Gear's own door), joins them with the con row's mob knowledge, and sends
 * main the answer; main puts it on the card on screen; the overlay draws one line, and the detail on a hover.
 * The join and the words are pinned in tests/conNeeds.test.mts.
 */
import { writeFileSync } from 'node:fs'
import type { ElectronApplication, Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'

const LINE = '[data-testid="con-card-needs-line"]'
const BOX = '[data-testid="con-card-needs"]'
const DETAIL = '[data-testid="con-card-need"]'
/** One of the lich's drops on its committed page (mobs.json `A Loathling Lich`). */
const ITEM = 'Wand of Souls'

/**
 * Add or take away the wish, through the same preload call the Gear area's wish list writes with, then the
 * change notice main sends when the Zone & loot overlay's heart writes it (`announceWishlistChanged`): the
 * app window's list reloads as it does for a heart.
 */
async function setWish(app: ElectronApplication, page: Page, on: boolean): Promise<void> {
  await page.evaluate(
    async ([item, add]) => {
      const list = await window.eq.getWishlist()
      const key = item.toLowerCase()
      const entries = list.entries.filter((e) => e.itemKey !== key)
      if (add) entries.push({ itemKey: key, name: item, kind: 'gear', addedAt: Date.now(), source: 'user' })
      await window.eq.setWishlist({ ...list, entries })
    },
    [ITEM, on] as const
  )
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('wishlist:changed')
  })
}

const lineOf = (card: Page): Promise<string> => card.$eval(LINE, (e) => (e as HTMLElement).innerText).catch(() => '')

/**
 * The card's picture, only when `CON_NEEDS_SHOT` names a file: captured off-screen (`stayHidden`), so no
 * window is ever shown. No check reads it; it is for a person reviewing the line.
 */
async function shootHidden(app: ElectronApplication): Promise<void> {
  const file = process.env.CON_NEEDS_SHOT
  if (file === undefined || file === '') return
  const b64 = await app.evaluate(async ({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=conCard'))
    if (!w) return ''
    w.webContents.invalidate()
    await new Promise((r) => setTimeout(r, 300))
    return (await w.webContents.capturePage(undefined, { stayHidden: true })).toPNG().toString('base64')
  })
  if (b64 !== '') writeFileSync(file, Buffer.from(b64, 'base64'))
}

/**
 * A drop on your wish list puts one line on the con card, its detail opens on a hover, and a mob with nothing
 * you need draws no line. `con` writes a con line and waits for its card.
 */
export async function stepNeededFromThisMob(
  { app, page, card }: { app: ElectronApplication; page: Page; card: Page },
  con: (line: string, expect: string) => Promise<string>,
  mob: { line: string; name: string }
): Promise<void> {
  const before = await lineOf(card)
  check('a mob with nothing you need draws no "Needed" line', before === '', before)
  await setWish(app, page, true)
  await con(mob.line, mob.name)
  const line = await settle(() => lineOf(card), (t) => t !== '', { timeoutMs: 20_000 }).catch(() => '')
  check('a drop on your wish list puts one line on the con card', line === `Needed: ${ITEM} (wish list)`, line)
  await card.hover(BOX).catch(() => undefined)
  const detail = await settle(() => card.$$eval(DETAIL, (es) => es.map((e) => (e as HTMLElement).innerText)), (d) => d.length > 0, { timeoutMs: 5000 }).catch(
    () => [] as string[]
  )
  check('…and its detail opens on a hover', detail.length === 1 && detail[0] === `${ITEM} · wish list`, detail.join(' | '))
  await shootHidden(app)
  await card.mouse.move(0, 0)
  await setWish(app, page, false)
}
