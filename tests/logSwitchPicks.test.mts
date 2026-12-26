// A fight or zone-session id restarts per log, so a pick made in one log is dropped when another is attached:
// main puts the fight selection back to live, and each meter overlay its own zone pick.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mountHook } from './hookHost.mjs'
import { useLogSwitched } from '../src/renderer/src/overlay/useLogSwitched.ts'

let character: (c: { logPath: string }) => void = () => undefined
;(globalThis as unknown as { window: unknown }).window = {
  eqOverlay: {
    onCharacter: (cb: typeof character) => {
      character = cb
      return (): void => undefined
    },
    logReadReport: () => Promise.resolve({ logFile: 'eqlog_A_x.txt' })
  }
}

test('another log is a switch; a rebuild of the same one is not', async () => {
  let switches = 0
  const host = mountHook(() => useLogSwitched(() => switches++))
  await new Promise((r) => setTimeout(r, 0))
  character({ logPath: 'C:/eq/eqlog_A_x.txt' })
  assert.equal(switches, 0)
  character({ logPath: 'C:/eq/eqlog_B_x.txt' })
  assert.equal(switches, 1)
  host.unmount()
})

test('main and both meters reset their picks on a switch', () => {
  const src = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
  assert.match(src('main/session.ts'), /if \(character\?\.logPath !== ref\.logPath\) setFightSelection\(LIVE_FIGHT\)\s+character = ref/)
  for (const meter of ['OverlayMeter', 'HealMeter']) {
    assert.match(src(`renderer/src/overlay/${meter}.tsx`), /useLogSwitched\(\(\) => setZoneSelection\('zone'\)\)/, meter)
  }
})
