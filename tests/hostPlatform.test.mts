// hostPlatform.test.mts — the renderer's platform, read off Chromium's user agent
// (src/renderer/src/lib/hostPlatform.ts): the Linux and Mac folder hint shows there and nowhere else.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hostPlatformOf, versionLabel } from '../src/renderer/src/lib/hostPlatform'

test('each desktop`s Electron user agent', () => {
  const tail = 'AppleWebKit/537.36 (KHTML, like Gecko) EQ Legends Companion CE/0.1.90 Chrome/140.0.0.0 Electron/45.0.0 Safari/537.36'
  assert.equal(hostPlatformOf(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${tail}`), 'windows')
  assert.equal(hostPlatformOf(`Mozilla/5.0 (X11; Linux x86_64) ${tail}`), 'linux')
  assert.equal(hostPlatformOf(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${tail}`), 'mac')
  assert.equal(hostPlatformOf(''), 'windows')
})

test('only the Linux build calls itself a beta beside its version', () => {
  assert.equal(versionLabel('0.1.85', 'windows'), '0.1.85')
  assert.equal(versionLabel('0.1.85', 'linux'), '0.1.85 Linux beta')
  assert.equal(versionLabel('', 'linux'), '')
})
