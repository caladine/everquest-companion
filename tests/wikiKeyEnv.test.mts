// The owner's eqlwiki API key in the development scripts (scripts/sources/wikiKeyEnv.ts), through both
// clients: sent to eqlwiki's api.php and nowhere else, never printed or written down, and a refusal ends
// the run with what to do. fetch is stubbed: nothing reaches the network.
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { WikiError, useWikiClock, wikiFile, wikiGet, wikiPost } from '../scripts/sources/wikiApi'
import { changedPages, pacing } from '../scripts/sources/deltaApi'
import { fetchParsedHtml } from '../scripts/sources/eqlegends'
import { resetWikiLedger, setWikiRun, wasInterrupted, wikiRunSummary } from '../scripts/sources/wikiLedger'
import { EQL_API, WIKI_KEY_DEADLINE, WIKI_KEY_ENV, WikiKeyError, readWikiKey, resetWikiKeyWarnings, wikiKeyPreflight } from '../scripts/sources/wikiKeyEnv'
import { WIKI_KEY_HEADER, WIKI_KEY_REQUIRED, WIKI_KEY_STATUS_HEADER } from '../src/shared/wikiKey'

const KEY = 'test-Key_0123456789'

/** A run with `key` in the environment (undefined: none), no waiting, and every warning collected. */
function setup(t: TestContext, key: string | undefined): string[] {
  const before = process.env[WIKI_KEY_ENV]
  if (key === undefined) delete process.env.EQL_WIKI_API_KEY
  else process.env[WIKI_KEY_ENV] = key
  let now = 1_000_000
  const restoreClock = useWikiClock({ now: () => now, sleep: async (ms) => void (now += ms) })
  pacing.delayMs = 0
  resetWikiKeyWarnings()
  resetWikiLedger()
  const warnings: string[] = []
  t.mock.method(console, 'warn', (line: string) => void warnings.push(line))
  t.after(() => {
    if (before === undefined) delete process.env.EQL_WIKI_API_KEY
    else process.env[WIKI_KEY_ENV] = before
    restoreClock()
    pacing.delayMs = 1000
    resetWikiKeyWarnings()
    resetWikiLedger()
  })
  return warnings
}

interface Sent {
  url: string
  init: RequestInit
}

function answer(t: TestContext, reply: () => Response): Sent[] {
  const sent: Sent[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    sent.push({ url, init })
    return reply()
  })
  return sent
}

const keyOf = (s: Sent): string | null => new Headers(s.init.headers).get(WIKI_KEY_HEADER)
const ok = (): Response => new Response(JSON.stringify({ query: { recentchanges: [] } }), { status: 200, headers: { [WIKI_KEY_STATUS_HEADER]: 'accepted' } })
const refused = (): Response => new Response(JSON.stringify({ error: { code: WIKI_KEY_REQUIRED, info: 'An API key is required.' } }), { status: 403, statusText: 'Forbidden' })
const delta = (): Promise<unknown> => changedPages('2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')

/** Every way a script calls eqlwiki's API. */
const CALLS: [string, () => Promise<unknown>][] = [
  ['wikiGet', () => wikiGet({ action: 'query', titles: 'Yaulp' })],
  ['wikiPost', () => wikiPost({ action: 'eqlmetadata', titles: 'A|B' })],
  ['the delta', delta]
]

for (const [name, call] of CALLS) {
  test(`${name} sends the trimmed key in the header, not in the address or body, and follows no redirect`, async (t) => {
    const warnings = setup(t, `  ${KEY}\r\n`)
    const sent = answer(t, ok)
    await call()
    assert.equal(keyOf(sent[0]), KEY)
    assert.equal(sent[0].init.redirect, 'manual')
    assert.match(new Headers(sent[0].init.headers).get('user-agent') ?? '', /kaltinril\/everquest-companion/)
    assert.doesNotMatch(sent[0].url + String(sent[0].init.body), new RegExp(KEY))
    assert.deepEqual(warnings, [])
  })

  test(`${name} with no key works as before and warns once for the process`, async (t) => {
    const warnings = setup(t, undefined)
    const sent = answer(t, ok)
    await call()
    await call()
    assert.equal(keyOf(sent[0]), null)
    assert.equal(sent[0].init.redirect, undefined)
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /EQL_WIKI_API_KEY is not set.*2026-12-31T17:00:00Z/)
  })

  test(`${name} refused for its key throws at once, saying which of the two it was`, async (t) => {
    setup(t, KEY)
    const sent = answer(t, refused)
    const withKey = await call().then(() => assert.fail('answered'), (e: unknown) => e)
    delete process.env.EQL_WIKI_API_KEY
    const without = await call().then(() => assert.fail('answered'), (e: unknown) => e)
    assert.equal(sent.length, 2, 'neither was tried again')
    for (const err of [withKey, without]) {
      assert.ok(err instanceof WikiKeyError)
      assert.ok(!(err instanceof WikiError), 'the scrapers read a WikiError as a missing page')
      assert.match(err.message, /Special:ApiKeys.*EQL_WIKI_API_KEY/)
      assert.ok(!err.message.includes(KEY))
    }
    assert.match((withKey as Error).message, /refused the API key/)
    assert.match((without as Error).message, /none was sent/)
  })

  test(`${name}: the same refusal on HTTP 200, and a redirect, end the call too`, async (t) => {
    setup(t, KEY)
    const sent = answer(t, () => new Response(JSON.stringify({ error: { code: WIKI_KEY_REQUIRED } }), { status: 200 }))
    await assert.rejects(call(), WikiKeyError)
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      sent.push({ url, init })
      return new Response(null, { status: 302, headers: { location: 'https://elsewhere.example/api.php' } })
    })
    await assert.rejects(call(), /302/)
    assert.equal(sent.length, 2)
  })
}

test('no other host and no file download gets the key', async (t) => {
  const warnings = setup(t, KEY)
  const sent = answer(t, () => new Response('{}', { status: 200 }))
  for (const api of ['https://wiki.project1999.com/api.php', 'https://www.mediawiki.org/w/api.php', 'http://eqlwiki.com/api.php', 'https://eqlwiki.com/api.php.evil.example/', 'https://eqlwiki.com.evil.example/api.php']) {
    await wikiGet({ action: 'query' }, api)
    await wikiPost({ action: 'query' }, api)
  }
  await wikiFile('https://eqlwiki.com/images/a.png')
  assert.equal(sent.length, 11)
  assert.deepEqual(sent.filter((s) => keyOf(s) !== null), [])
  assert.deepEqual(warnings, [])
})

test('a page lookup that reads a wiki failure as no page still stops on a refused key', async (t) => {
  setup(t, KEY)
  answer(t, refused)
  await assert.rejects(fetchParsedHtml('Plane of Sky'), WikiKeyError)
})

test('a 403 that is not about the key is an ordinary failure', async (t) => {
  setup(t, KEY)
  answer(t, () => new Response('blocked', { status: 403, statusText: 'Forbidden' }))
  await assert.rejects(wikiGet({ action: 'query' }), (e: unknown) => e instanceof WikiError && e.status === 403)
  await assert.rejects(delta(), /403 Forbidden/)
})

test('a key the wiki does not accept while it still answers is named once, told or not', async (t) => {
  const warnings = setup(t, KEY)
  for (const headers of [{ [WIKI_KEY_STATUS_HEADER]: 'invalid' }, {}]) {
    warnings.length = 0
    resetWikiKeyWarnings()
    answer(t, () => new Response('{"query":{}}', { status: 200, headers }))
    await wikiGet({ action: 'query' })
    await wikiGet({ action: 'query' })
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /did not accept/)
  }
  assert.ok(!warnings[0].includes(KEY))
})

test('a value that is no key is refused before anything is sent, and not shown', async (t) => {
  setup(t, undefined)
  const sent = answer(t, ok)
  for (const bad of ['two words', 'line\nbreak', 'nul\u0001l', 'caf\u00e9']) {
    assert.throws(() => readWikiKey({ [WIKI_KEY_ENV]: bad }), (e: unknown) => e instanceof WikiKeyError && !e.message.includes(bad))
  }
  assert.equal(readWikiKey({ [WIKI_KEY_ENV]: '  ' }), null)
  process.env[WIKI_KEY_ENV] = 'two words'
  await assert.rejects(wikiGet({ action: 'query' }), WikiKeyError)
  await assert.rejects(delta(), WikiKeyError)
  assert.equal(sent.length, 0)
})

test('the ledger line never holds the key, even one typed on the command line', async (t) => {
  setup(t, KEY)
  answer(t, ok)
  const argv = process.argv
  t.after(() => void (process.argv = argv))
  process.argv = ['node', 'wiki-call.mts', '--reason', KEY]
  setWikiRun('ad-hoc', `trying ${KEY}`)
  await wikiGet({ action: 'query' })
  const line = JSON.stringify(wikiRunSummary())
  assert.ok(!line.includes(KEY))
  assert.match(line, /trying \[wiki key\]/)
})

test('the preflight warns before the deadline, stops from it on, and passes with a key', () => {
  const at = Date.parse(WIKI_KEY_DEADLINE)
  assert.match(wikiKeyPreflight(new Date(at - 1), {}).warn ?? '', /still works/)
  assert.match(wikiKeyPreflight(new Date(at), {}).stop ?? '', /Special:ApiKeys/)
  assert.deepEqual(wikiKeyPreflight(new Date(at), { [WIKI_KEY_ENV]: KEY }), {})
  assert.ok(wikiKeyPreflight(new Date(at - 1), { [WIKI_KEY_ENV]: 'two words' }).stop)
  assert.equal(EQL_API, 'https://eqlwiki.com/api.php')
})

test('an interrupted follow-up is told from a failed one', () => {
  assert.deepEqual([null, 129, 130, 143, 0xc000013a].map(wasInterrupted), [true, true, true, true, true])
  assert.deepEqual([0, 1, 2].map(wasInterrupted), [false, false, false])
})

test('the ledger line says what became of the key, call by call', async (t) => {
  setup(t, KEY)
  let status: string | null = 'accepted'
  answer(t, () => new Response('{"query":{}}', { headers: status === null ? {} : { [WIKI_KEY_STATUS_HEADER]: status } }))
  await wikiGet({ action: 'query' })
  await delta()
  status = `invalid ${KEY}`
  await wikiGet({ action: 'query' })
  status = null
  await wikiGet({ action: 'query' })
  delete process.env.EQL_WIKI_API_KEY
  await wikiGet({ action: 'query' })
  await wikiFile('https://eqlwiki.com/images/a.png')
  assert.deepEqual(wikiRunSummary().key, { accepted: 2, 'invalid [wiki key]': 1, 'no status': 1, 'not sent': 1 })
})
