// debuffAlertSteps — THE BUFFS TAB'S "DEBUFFED ALERT" ROW, IN THE REAL APP (queue item 7, U2).
//
// The choices, the words and who can cure are pinned in tests/debuffCure.test.mts and the landings in
// engine/crates/fold/tests/debuff_on_you.rs. What only the running app can show: the row is drawn under the overlay
// options, its kinds are the defaults (all but Other), and a chip pressed is kept. Ends as it began.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'

const ROW = '[data-testid="buffs-debuff-alert"]'
const chip = (k: string): string => `[data-testid="buffs-debuff-kind-${k}"]`
const on = (page: Page, k: string): Promise<boolean> => page.evaluate((s) => document.querySelector(s)?.getAttribute('data-on') === 'true', chip(k))

export async function stepDebuffAlertRow(page: Page): Promise<void> {
  await page.click('[data-testid="nav-buffs"]', { timeout: 15_000 })
  const drawn = await settle(() => page.$(ROW), (e) => e !== null, { timeoutMs: 15_000 })
  if (!check('the Buffs tab draws the Debuffed alert row', drawn !== null)) return
  const defaults = await Promise.all(['poison', 'disease', 'curse', 'slow', 'root', 'snare', 'other'].map((k) => on(page, k)))
  check('its kinds are the defaults: all but Other', defaults.join(',') === 'true,true,true,true,true,true,false', defaults.join(','))
  await page.click(chip('other'))
  check('a pressed chip is kept', await settle(() => on(page, 'other'), (v) => v, { timeoutMs: 5_000 }))
  await page.click(chip('other'))
  check('…and pressed again it is off', !(await settle(() => on(page, 'other'), (v) => !v, { timeoutMs: 5_000 })))
}
