// "Anything wearing a tooltip shows the hand" (owner, 2026-08-04). It holds only while every file takes the
// Tooltip from lib/Tooltip, whose class the theme gives the cursor. The first guard of this name went in the
// bulk test prune of 2026-08-25 (b6ff987bb), and 20 files had drifted by 2026-12-24.
// It also holds the two lists where a hover card once covered the controls above it: Loot (JOS-127) and
// Plane of Sky (JOS-143, JOS-181).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RENDERER = fileURLToPath(new URL('../src/renderer/src/', import.meta.url))
const read = (rel: string): string => readFileSync(join(RENDERER, rel), 'utf8')
const FILES = readdirSync(RENDERER, { recursive: true, encoding: 'utf8' })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.tsx?$/.test(f))

/** Does this file take MUI's own Tooltip, as a name off the package or from its own path? */
function takesMuiTooltip(src: string): boolean {
  if (/from '@mui\/material\/Tooltip'/.test(src)) return true
  return [...src.matchAll(/import \{([^}]*)\} from '@mui\/material'/g)].some((m) => m[1].split(',').some((n) => /^Tooltip( as |$)/.test(n.trim())))
}

test("lib/Tooltip is the only file that takes MUI's Tooltip", () => {
  assert.ok(FILES.length > 500, `read ${String(FILES.length)} files`)
  assert.deepEqual(FILES.filter((f) => takesMuiTooltip(read(f))), ['lib/Tooltip.tsx'])
})

test('the class the wrapper puts on is the one the theme gives the hand', () => {
  const cls = /TIP_ANCHOR_CLASS = '([^']+)'/.exec(read('lib/Tooltip.tsx'))?.[1]
  assert.ok(cls !== undefined)
  assert.ok(read('theme/theme.ts').includes(`.${cls}`))
})

test('no hover card that can hold a click on the Loot toolbar or the Plane of Sky controls', () => {
  for (const f of ['features/loot/LootChrome.tsx', 'features/loot/LootView.tsx', 'features/posky/CleanupList.tsx', 'features/posky/TurnInControls.tsx']) {
    const src = read(f)
    assert.ok(!/<(Tooltip|ItemTooltip)[\s>]/.test(src), f)
    for (const [card] of src.matchAll(/<KnownItemTooltip[^>]*>/g)) assert.match(card, /\bclickThrough\b/, f)
  }
})

test('a Plane of Sky item card always lets the click through', () => {
  assert.match(read('features/posky/SkyItemCard.tsx'), /<KnownItemTooltip[\s\S]*?\s+clickThrough\s+>/)
})
