// The app's permission policy refuses the web clipboard (src/renderer/src/lib/clipboard.ts), so a
// button that calls it copies nothing. Every copy goes through `copyText` / `writeClipboard`.

import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '..', 'src', 'renderer', 'src')

test('no renderer code calls navigator.clipboard', () => {
  const calls = readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f))
    .filter((f) => /navigator\.clipboard\s*\.\s*\w/.test(readFileSync(join(ROOT, f), 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '')))
  assert.deepEqual(calls, [])
})
