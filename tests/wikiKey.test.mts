// wikiKey.test.mts — the player's own eqlwiki API key (owner, 2026-12-23; requirements/wiki-traffic.md):
// sent in a header to api.php only and written nowhere in the clear; no usable key, no request; a refusal
// stops every read until the key is replaced. `fetch` is stubbed: nothing here reaches the wiki.

import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWikiClient, readForKeyTest, resetWikiBudget } from '../src/main/wikiClient'
import { deleteWikiKey, initWikiKey, saveWikiKey, testWikiKey, wikiKeyForRequest, wikiKeyProblem, wikiKeyStatus, wikiReadMiss, type WikiKeyDeps } from '../src/main/wikiKey'
import { resetWikiUsage, setWikiUsageFile, wikiUsageSummary } from '../src/main/wikiUsage'
import { WIKI_KEY_HEADER, WIKI_KEY_REQUIRED, WIKI_KEY_STATUS_HEADER, wikiKeyWords } from '../src/shared/wikiKey'
import { fakeCrypt } from './wikiKeyFixture.mjs'

const KEY = 'k3y-One_abcdefgh'
const KEY2 = 'k3y-Two_ijklmnop'

interface Sent {
  url: string
  init: RequestInit
  key: string | null
}

const realFetch = globalThis.fetch
let dir = ''
let sent: Sent[] = []
let warned: string[] = []
let answer: () => Response | Promise<Response> = () => Response.json({ query: { search: [] } })

const file = (): string => join(dir, 'wiki-key.json')
const ledger = (): string => join(dir, 'wiki-requests.jsonl')
const start = (crypt: WikiKeyDeps['crypt'] = fakeCrypt()): void => initWikiKey({ file: file(), crypt, warn: (m) => warned.push(m) })
const refusal = (): Response => Response.json({ error: { code: WIKI_KEY_REQUIRED, info: 'A key is needed' } }, { status: 403 })
const accepted = (): Response => Response.json({ query: { search: [] } }, { headers: { [WIKI_KEY_STATUS_HEADER]: 'accepted' } })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'eqc-wikikeytest-'))
  sent = []
  warned = []
  answer = () => Response.json({ query: { search: [] } })
  globalThis.fetch = ((input: string | URL | Request, init: RequestInit = {}) => {
    sent.push({ url: String(input), init, key: new Headers(init.headers).get(WIKI_KEY_HEADER) })
    return Promise.resolve(answer())
  }) as typeof fetch
  let now = 1_000_000
  resetWikiBudget({ now: () => now, sleep: (ms) => ((now += ms), Promise.resolve()) })
  resetWikiUsage()
  setWikiUsageFile(ledger())
  start()
})
afterEach(() => {
  globalThis.fetch = realFetch
  initWikiKey(null)
  setWikiUsageFile(null)
  resetWikiUsage()
  resetWikiBudget()
  rmSync(dir, { recursive: true, force: true })
})

test('NO KEY, NO REQUEST: every read is null as offline is, and nothing is counted', async () => {
  const c = createWikiClient('item copy')
  assert.equal(await c.searchTitles('x'), null)
  assert.equal(await c.fetchPage('x'), null)
  assert.equal(await c.fetchDrops('x'), null)
  assert.equal(await readForKeyTest(), false)
  assert.equal((await testWikiKey(readForKeyTest)).ok, false)
  assert.equal(sent.length, 0)
  assert.equal(wikiUsageSummary(), null)
  assert.equal(existsSync(ledger()), false)
  assert.equal(await wikiReadMiss(), 'noKey')
  assert.deepEqual(await wikiKeyStatus(), { state: 'none', encryptionAvailable: true })
})

test('THE KEY GOES IN ONE HEADER TO api.php AND NOWHERE ELSE: not the URL, the ledger, the file, the log or an answer', async () => {
  const said = await saveWikiKey(`  ${KEY}\n`)
  assert.equal(said.ok, true)
  assert.equal(await wikiReadMiss(), null)
  answer = accepted
  await createWikiClient('item copy').searchTitles('x')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].key, KEY, 'trimmed')
  assert.ok(sent[0].url.startsWith('https://eqlwiki.com/api.php?'))
  assert.equal(sent[0].init.redirect, 'manual', 'a redirect is not followed')
  const status = await wikiKeyStatus()
  assert.deepEqual(status, { state: 'accepted', encryptionAvailable: true })
  const seen = [sent[0].url, JSON.stringify(said), JSON.stringify(status), ...warned, ...readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8'))].join('\n')
  assert.ok(!seen.includes(KEY))
  assert.equal(readFileSync(ledger(), 'utf8').trim().split('\n').length, 1)
})

test('A REDIRECT IS AN ANSWER WE DO NOT FOLLOW', async () => {
  await saveWikiKey(KEY)
  answer = () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.example/' } })
  assert.equal(await createWikiClient().fetchPage('x'), null)
  assert.equal(sent.length, 1)
  assert.equal((await wikiKeyStatus()).state, 'saved')
})

test('A REFUSAL STOPS EVERY CLIENT, ACROSS A RESTART, UNTIL THE KEY IS REPLACED', async () => {
  await saveWikiKey(KEY)
  answer = refusal
  const a = createWikiClient('item copy')
  const b = createWikiClient('mob copy')
  assert.deepEqual(await Promise.all([a.searchTitles('x'), b.fetchPage('x')]), [null, null])
  assert.equal(sent.length, 1, 'the read queued behind the refused one is not sent')
  assert.equal(await wikiReadMiss(), 'keyRejected')
  start()
  assert.equal(await a.fetchPage('x'), null)
  assert.equal((await testWikiKey(readForKeyTest)).ok, false)
  assert.equal(sent.length, 1)
  assert.equal((await wikiKeyStatus()).state, 'rejected')
  answer = accepted
  await saveWikiKey(KEY2)
  assert.deepEqual(await a.searchTitles('x'), [])
  assert.equal(sent[1].key, KEY2)
})

test('ANY OTHER 403 SAYS NOTHING ABOUT THE KEY', async () => {
  await saveWikiKey(KEY)
  const c = createWikiClient()
  for (const body of ['<html>Forbidden</html>', '', 'null', JSON.stringify({ error: { code: 'permissiondenied' } })]) {
    answer = () => new Response(body, { status: 403 })
    assert.equal(await c.fetchPage('x'), null)
    assert.equal((await wikiKeyStatus()).state, 'saved', body)
  }
  assert.equal(sent.length, 4)
})

test('A KEY REPLACED WHILE A REQUEST IS OUT IS NOT JUDGED BY THE OLD KEY’S ANSWER', async () => {
  for (const [late, name] of [[refusal, 'refusal'], [accepted, 'acceptance']] as const) {
    await saveWikiKey(KEY)
    let release: (r: Response) => void = () => undefined
    let out: () => void = () => undefined
    const isOut = new Promise<void>((r) => (out = r))
    answer = () => {
      out()
      return new Promise<Response>((r) => (release = r))
    }
    const read = createWikiClient().fetchPage('x')
    await isOut
    await saveWikiKey(KEY2)
    release(late())
    await read
    assert.equal((await wikiKeyStatus()).state, 'saved', name)
    assert.equal((await wikiKeyForRequest())?.key, KEY2)
  }
})

test('TEST SENDS ONE SMALL READ, IN THE LEDGER UNDER ITS OWN NAME, and says what the wiki said', async () => {
  await saveWikiKey(KEY)
  answer = () => Response.json({ query: { statistics: {} } })
  assert.equal((await testWikiKey(readForKeyTest)).ok, false, 'no word on the key is not called accepted')
  answer = accepted
  const r = await testWikiKey(readForKeyTest)
  assert.equal(r.ok, true)
  assert.equal(r.status.state, 'accepted')
  answer = () => Promise.reject(new Error('offline'))
  assert.match((await testWikiKey(readForKeyTest)).message, /could not be reached/)
  answer = refusal
  const no = await testWikiKey(readForKeyTest)
  assert.equal(no.ok, false)
  assert.equal(no.status.state, 'rejected')
  assert.equal(sent.length, 4)
  assert.match(wikiUsageSummary() ?? '', /wiki key test 4/)
})

test('TEST ANSWERS FOR NOW: a key accepted before and not this time is not called accepted; no answer changes nothing', async () => {
  await saveWikiKey(KEY)
  answer = accepted
  assert.equal((await testWikiKey(readForKeyTest)).ok, true)
  answer = () => Promise.reject(new Error('offline'))
  assert.equal((await testWikiKey(readForKeyTest)).status.state, 'accepted')
  answer = () => Response.json({ query: { statistics: {} } })
  const r = await testWikiKey(readForKeyTest)
  assert.equal(r.ok, false)
  assert.equal(r.status.state, 'saved')
})

test('A DELETE THAT CANNOT REMOVE THE FILE still stops the key, and tells the window', async () => {
  const at = mkdtempSync(join(tmpdir(), 'eqc-wikikey-stuck-'))
  const file = join(at, 'wiki-key.json')
  let told = 0
  initWikiKey({ file, crypt: fakeCrypt(), onChange: () => (told += 1) })
  await saveWikiKey(KEY)
  rmSync(file)
  mkdirSync(file) // a folder in its place: rmSync will not take it
  told = 0
  const r = await deleteWikiKey()
  assert.deepEqual([r.ok, r.status.state, told], [false, 'none', 1])
  assert.equal(await wikiKeyForRequest(), null)
  rmSync(at, { recursive: true, force: true })
})

test('A PASTE THAT CANNOT BE A KEY IS REFUSED, and the key saved before stays', async () => {
  await saveWikiKey(KEY)
  for (const bad of ['', '   ', 'two words here', 'line\nbreak-key', 'ключ-от-вики', 'short', 'x'.repeat(513), 42, null, undefined, { key: KEY2 }]) {
    assert.equal((await saveWikiKey(bad)).ok, false, String(bad))
  }
  assert.equal((await wikiKeyForRequest())?.key, KEY)
  assert.equal(wikiKeyProblem('x'.repeat(512)), null)
})

test('WITHOUT ENCRYPTION NOTHING IS SAVED; a failing one saves nothing and quotes nothing', async () => {
  start({ ...fakeCrypt(), available: () => Promise.resolve(false) })
  const r = await saveWikiKey(KEY)
  assert.equal(r.ok, false)
  assert.equal(r.status.encryptionAvailable, false)
  start({ ...fakeCrypt(), encrypt: (t) => Promise.reject(new Error(`cannot encrypt ${t}`)) })
  const failed = await saveWikiKey(KEY)
  assert.equal(failed.ok, false)
  assert.ok(!JSON.stringify([failed, warned]).includes(KEY))
  assert.deepEqual(readdirSync(dir), [])
})

test('THE KEY SURVIVES A RESTART; DELETE TAKES IT OFF THE DISK, a crashed write’s temp file too', async () => {
  await saveWikiKey(KEY)
  start()
  assert.equal((await wikiKeyForRequest())?.key, KEY)
  writeFileSync(`${file()}.123.tmp`, 'left by a crash')
  assert.equal((await deleteWikiKey()).ok, true)
  assert.deepEqual(readdirSync(dir), [])
  start()
  assert.equal(await wikiReadMiss(), 'noKey')
})

test('A DELETE WHILE A SAVE IS STILL ENCRYPTING WINS', async () => {
  let go: () => void = () => undefined
  let begun: () => void = () => undefined
  const encrypting = new Promise<void>((r) => (begun = r))
  const crypt = fakeCrypt()
  start({
    ...crypt,
    encrypt: async (t) => {
      begun()
      await new Promise<void>((r) => (go = r))
      return crypt.encrypt(t)
    }
  })
  const save = saveWikiKey(KEY)
  await encrypting
  await deleteWikiKey()
  go()
  assert.equal((await save).ok, false)
  assert.equal(existsSync(file()), false)
})

test('A ROTATED OS KEY RE-ENCRYPTS THE SAVED KEY; one this computer cannot read is not used and says so', async () => {
  await saveWikiKey(KEY)
  const crypt = fakeCrypt()
  start({ ...crypt, encrypt: async (t) => `v2:${await crypt.encrypt(t)}`, decrypt: async (e) => ({ ...(await crypt.decrypt(e)), renew: true }) })
  assert.equal((await wikiKeyForRequest())?.key, KEY)
  assert.match(readFileSync(file(), 'utf8'), /"keyEnc":"v2:/)
  start({ ...crypt, decrypt: () => Promise.reject(new Error('another PC')) })
  const s = await wikiKeyStatus()
  assert.deepEqual(s, { state: 'none', encryptionAvailable: true, unreadable: true })
  assert.match(wikiKeyWords(s), /cannot be read/)
  assert.equal(await wikiReadMiss(), 'noKey')
})
