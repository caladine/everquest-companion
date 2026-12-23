// wikiKeyFixture.mts — a saved wiki key for the tests that drive a wiki read: without one the client
// sends nothing (src/main/wikiKey.ts). The encryption is a stand-in and the file is in a throwaway folder.

import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initWikiKey, saveWikiKey, type WikiKeyDeps } from '../src/main/wikiKey'

export const TEST_WIKI_KEY = 'unit-test-wiki-key-0001'

/** Reversible and never the plain text, so a leaked key shows up in a file read. */
export const fakeCrypt = (): WikiKeyDeps['crypt'] => ({
  available: () => Promise.resolve(true),
  encrypt: (text) => Promise.resolve(Buffer.from([...text].reverse().join('')).toString('base64')),
  decrypt: (enc) => Promise.resolve({ text: [...Buffer.from(enc, 'base64').toString()].reverse().join(''), renew: false })
})

/** Save `TEST_WIKI_KEY` for this process. The folder goes when the process exits. */
export async function useTestWikiKey(): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-wikikey-'))
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }))
  initWikiKey({ file: join(dir, 'wiki-key.json'), crypt: fakeCrypt() })
  assert.equal((await saveWikiKey(TEST_WIKI_KEY)).ok, true)
}
