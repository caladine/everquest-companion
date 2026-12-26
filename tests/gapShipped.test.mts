// Copy on the Gaps tab with no usable wiki key (owner, 2026-12-23: "work around the rest with cache"):
// no request on any path, the shipped title list and data answer, only what a page lacks is given, and
// each reason is said apart. `electron` and `fetch` are stubbed, as tests/wikiTraffic.test.mts does, so
// nothing here reaches a network. The with-key results are that file's; the last test re-checks them.

import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { WikiReadMiss } from '../src/shared/wikiKey'
import { KEY_MISS_WORDS, pieceText, shippedDropsCopy, shippedMobCopy } from '../src/shared/gapShipped'
import { questShippedCopy } from '../src/shared/gapQuestLacks'
import type { MobEntry } from '../src/shared/mobTypes'
import { useTestWikiKey } from './wikiKeyFixture.mjs'

const userData = mkdtempSync(join(tmpdir(), 'eqc-gapshipped-'))
const STUB = 'eqc-stub:electron'
registerHooks({
  resolve: (spec, ctx, next) => (spec === 'electron' ? { url: STUB, format: 'commonjs', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) =>
    url === STUB
      ? {
          format: 'commonjs',
          shortCircuit: true,
          source: `module.exports = { app: { getPath: () => ${JSON.stringify(userData)}, isPackaged: false, getVersion: () => '0.0.0' }, ipcMain: { handle() {} } }`
        }
      : next(url, ctx)
})

const asked: string[] = []
const ZERO_HITS = (): Response => Response.json({ query: { search: [] } })
let answer: () => Response | Promise<Response> = ZERO_HITS
const realFetch = globalThis.fetch
globalThis.fetch = ((input: string | URL | Request) => {
  asked.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
  return Promise.resolve(answer())
}) as typeof fetch

const { resetWikiBudget } = await import('../src/main/wikiClient')
let now = 1_000_000
resetWikiBudget({ now: () => now, sleep: (ms) => ((now += ms), Promise.resolve()) })
const { stubReadMiss } = await import('../src/main/gapReadMiss')
const { copyLookup, copyPageRead } = await import('../src/main/gapCopyLookup')
const { readQuestPage } = await import('../src/main/gapQuestLive')
const { listedVerdict, shippedPage } = await import('../src/main/gapShippedPage')
const { listedTitle, wikiTitlesBuiltAt } = await import('../src/main/wikiTitles')
const { knownItem } = await import('../src/main/itemLookup')
const { knownMob } = await import('../src/main/mobLookup')

let miss: WikiReadMiss | null = null
beforeEach(async () => {
  await useTestWikiKey() // a fresh one each time: a test may have had it refused
  asked.length = 0
  answer = ZERO_HITS
  miss = 'noKey'
  stubReadMiss(() => Promise.resolve(miss))
})
after(async () => {
  globalThis.fetch = realFetch
  stubReadMiss()
  resetWikiBudget()
  await new Promise((r) => setTimeout(r, 1800))
  rmSync(userData, { recursive: true, force: true })
})

test('NO USABLE KEY, NO REQUEST: every Copy path answers with the reason and asks nothing', async () => {
  for (const why of ['noKey', 'keyRejected'] as const) {
    miss = why
    assert.equal(await copyLookup('item', `Zzyzx Unasked Ring ${why}`), 'unchecked')
    assert.equal(await copyLookup('mob', `a zzyzx unasked wolf ${why}`), 'unchecked')
    assert.deepEqual(await copyPageRead(`a zzyzx unasked bear ${why}`), { notAsked: why })
    assert.deepEqual(await copyPageRead(`a zzyzx unasked bear ${why}`, 'A zzyzx unasked bear (Nowhere)'), { notAsked: why })
    assert.deepEqual(await readQuestPage(`Zzyzx Unasked Quest ${why}`), { notAsked: why })
  }
  shippedPage('mob', 'a zzyzx unasked bear')
  shippedPage('item', 'Zzyzx Unasked Ring')
  shippedPage('quest', 'Zzyzx Unasked Quest?')
  assert.deepEqual(asked, [])
})

test('"NOT LISTED" IS NEVER A LIVE ANSWER: no verdict of no page, nothing in the 7-day cache, and a key asks at once', async () => {
  assert.equal(await copyLookup('item', 'Zzyzx Stale Charm'), 'unchecked')
  assert.equal(await copyLookup('mob', 'a zzyzx stale beetle'), 'unchecked')
  assert.equal(knownItem('Zzyzx Stale Charm'), null)
  assert.equal(knownMob('a zzyzx stale beetle'), null)
  miss = null
  assert.equal(await copyLookup('item', 'Zzyzx Stale Charm'), 'noPage')
  assert.equal(asked.length, 1)
})

test('A KEY REFUSED DURING THE READ is said as refused, and kept nowhere', async () => {
  miss = null
  answer = () => {
    miss = 'keyRejected'
    return Response.json({ error: { code: 'eql-key-required' } }, { status: 403 })
  }
  assert.deepEqual(await copyPageRead('a zzyzx refused bear'), { notAsked: 'keyRejected' })
  now += 3_600_000
  miss = null
  await useTestWikiKey() // the player saved another
  assert.equal(await copyLookup('item', 'Zzyzx Refused Ring'), 'unchecked')
  assert.equal(knownItem('Zzyzx Refused Ring'), null, 'no 30-minute offline miss either')
})

test('A KEY REPLACED DURING THE READ: the old key\'s miss is not kept, so the new one asks at once', async () => {
  miss = null
  for (const [domain, name, known] of [['item', 'Zzyzx Swapped Ring', knownItem], ['mob', 'a zzyzx swapped bear', knownMob]] as const) {
    answer = async () => {
      await useTestWikiKey()
      return Response.json({ error: { code: 'eql-key-required' } }, { status: 403 })
    }
    assert.equal(await copyLookup(domain, name), 'unchecked')
    assert.equal(known(name), null)
    answer = ZERO_HITS
    assert.equal(await copyLookup(domain, name), 'noPage')
  }
})

test('THE TITLE LIST FOLLOWS THE WIKI: first letter free, underscores are spaces, other capitals name the page', () => {
  assert.match(wikiTitlesBuiltAt(), /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(listedTitle('fire Beetle Eye'), 'Fire Beetle Eye')
  assert.equal(listedTitle('Fire_Beetle_Eye'), 'Fire Beetle Eye')
  assert.equal(listedTitle('Zzyzx Nothing'), undefined)
  assert.equal(listedVerdict('item', 'Fire Beetle Eye'), 'hasPage')
  assert.equal(listedVerdict('item', 'Fire beetle EYE'), 'otherPage:Fire Beetle Eye')
})

test('the shipped title list is sorted, unique, one title a line, and holds every item, mob and quest page', () => {
  const text = readFileSync('src/main/data/wikiTitles.json', 'utf8').replace(/\r\n/g, '\n')
  const file = JSON.parse(text) as { count: number; titles: string[] }
  assert.equal(file.titles.length, file.count)
  assert.equal(new Set(file.titles).size, file.count)
  assert.ok(file.titles.every((t, i) => i === 0 || file.titles[i - 1] < t))
  assert.equal(text.split('\n').filter((l) => /^".*",?$/.test(l)).length, file.count)
  const quests = JSON.parse(readFileSync('src/renderer/src/data/eqlegends/quests.json', 'utf8')) as { quests: { page: string }[] }
  assert.deepEqual(quests.quests.filter((q) => listedTitle(q.page) === undefined), [])
})

test('a page is found by the title the row gives, and its record is that page’s, never a cousin’s', () => {
  const bandit = shippedPage('mob', 'a bandit', 'A bandit (Eastern Karana)')
  assert.equal(bandit.page, 'A bandit (Eastern Karana)')
  assert.equal(bandit.mob?.page, 'A bandit (Eastern Karana)')
  const none = shippedPage('mob', 'a bandit', 'A bandit (Nowhere At All)')
  assert.equal(none.page, undefined)
  assert.equal(none.mob, undefined)
  assert.equal(shippedPage('quest', 'Unfortunate News').page, 'Unfortunate News')
  assert.deepEqual(shippedPage('item', "100' of Waterproofed Rope").dropsFrom, ['a haunted seachest'])
})

const DRAFT = `{{Classic Era}}
{{Namedmobpage

| imagefilename     = npc_a_burnt_zombie.png

| name              = a burnt zombie
| level             = 45
| special           = Flurries
| zone              = [[Befallen]]
| location          = (-120, 318)

| description =

:You say, 'Hail'

| known_loot =

<ul>
<li> {{:Bone Chips}}</li>
<li> {{:Festering Cloak}}</li>
</ul>

| factions =

* [[Befallen Inhabitants]]

}}

[[Category:Befallen]]
`
const MOB: MobEntry = { page: 'A burnt zombie', name: 'a burnt zombie', level: '44 - 46', zones: ['Befallen'], drops: ['Bone Chips'] }

test('A MOB COPY WITHOUT A KEY IS PIECES, NEVER A PAGE: empty fields, new list lines, the rest said', () => {
  const c = shippedMobCopy(MOB, DRAFT)
  assert.deepEqual(c.lacks.map((p) => [p.field, p.add === true]), [['known_loot', true]])
  assert.equal(c.lacks[0].value, '<li> {{:Festering Cloak}}</li>')
  assert.deepEqual(c.stated.map((p) => [p.field, p.page]), [], 'a level inside the page range says nothing against it')
  assert.deepEqual(shippedMobCopy(MOB, DRAFT.replace('= 45', '= 50')).stated, [{ field: 'level', value: '44-50', page: '44 - 46' }])
  assert.deepEqual(c.unknown.map((p) => p.field), ['imagefilename', 'special', 'location', 'description', 'factions'], 'a field the data holds no value for is not called empty: the page may say it in words')
  const text = c.lacks.map(pieceText).join('\n')
  assert.doesNotMatch(text, /\{\{Namedmobpage|\[\[Category:|Bone Chips/)
  // No record of the page: nothing is claimed lacking.
  assert.deepEqual(shippedMobCopy(undefined, DRAFT).lacks, [])
})

test('a dropsfrom copy without a key gives only the lines the page did not name, under their zone', () => {
  const draft = '|dropsfrom = \n\n[[Befallen]]\n\n* [[A Skeleton]]\n* [[Marda]] - gives it\n'
  const some = shippedDropsCopy(['a skeleton'], draft)
  assert.equal(some.added, 1)
  assert.equal(some.text, '[[Befallen]]\n\n* [[Marda]] - gives it\n')
  assert.deepEqual(shippedDropsCopy(['a skeleton', 'Marda'], draft), { text: '', added: 0, known: true })
  assert.equal(shippedDropsCopy([], draft).text, draft)
  assert.equal(shippedDropsCopy(undefined, draft).known, false)
})

const ROW = {
  name: 'Zzyzx Errand',
  quest: {
    giver: 'Marda',
    zone: 'Befallen',
    npcs: ['Marda', 'Gynok'],
    reruns: 0,
    steps: [{ at: '2026-12-01 10:00:00', kind: 'updated' as const, npc: 'Marda', zone: 'Befallen', talk: [{ who: 'You', text: 'what errand' }, { who: 'Marda', text: 'Bring me a bone.' }], offered: ['Bone Chips'], experience: true }]
  }
}
const GUIDE = "= Reward =\n\n* Experience\n\n= Walkthrough =\n\nYou say, 'what errand'\n\n''You gain experience!!''"
const ENTRY = { name: 'Zzyzx Errand', page: 'Zzyzx Errand', giver: 'Marda', relatedNpcs: ['None'] }

test('A QUEST COPY WITHOUT A KEY IS THE LINES THE SHIPPED PAGE LACKS: table rows, names, walkthrough, no category', () => {
  const c = questShippedCopy(ROW, { page: 'Zzyzx Errand', guide: GUIDE, entry: ENTRY })
  assert.equal(c.kind, 'lacks')
  assert.match(c.text, /Starts In: '''\n\| \[\[Befallen\]\]/)
  assert.match(c.text, /<!-- Related NPCs: add to the row -->\n\[\[Gynok\]\]/)
  assert.match(c.text, /: Marda says, 'Bring me a bone\.'/)
  assert.match(c.text, /Hand \[\[Bone Chips\]\]/)
  assert.doesNotMatch(c.text, /what errand|YouGainExperience|Category:|Quest Giver|questTopTable/, 'nothing the page has, and no page')
  const again = questShippedCopy(ROW, { page: 'Zzyzx Errand', guide: `${GUIDE}\n\n: Marda says, 'Bring me a bone.'\n\nHand [[Bone Chips]] to [[Marda]]:`, entry: { ...ENTRY, startZone: 'Befallen', relatedNpcs: ['Gynok'] } })
  assert.deepEqual([again.kind, again.text, again.changes], ['lacks', '', []])
})

test('a quest page the app holds no whole text of is said so, and no page listed is a new page', () => {
  assert.equal(questShippedCopy(ROW, { page: 'Zzyzx Errand' }).kind, 'logOnly')
  assert.equal(questShippedCopy(ROW, { page: 'Zzyzx Errand', guide: "= Walkthrough =\n''See [[Other]]: Steps''", entry: ENTRY }).kind, 'logOnly')
  const fresh = questShippedCopy(ROW, {})
  assert.equal(fresh.kind, 'unlisted')
  assert.match(fresh.text, /questTopTable/)
})

test('THE THREE REASONS ARE WORDED APART, and the dialogs keep their line for a wiki out of reach', () => {
  assert.match(KEY_MISS_WORDS.noKey.line, /^Add your wiki key/)
  assert.match(KEY_MISS_WORDS.keyRejected.line, /refused/)
  for (const f of ['MobCopyDialog', 'GiftCopyDialog']) assert.match(readFileSync(`src/renderer/src/features/gaps/${f}.tsx`, 'utf8'), /Couldn't reach the wiki/)
  assert.match(readFileSync('src/renderer/src/features/gaps/QuestCopyDialog.tsx', 'utf8'), /Couldn't read the wiki/)
  for (const w of Object.values(KEY_MISS_WORDS)) assert.doesNotMatch(w.line, /reach the wiki/)
})

test('WITH A KEY NOTHING CHANGES: the live read answers, and a wiki out of reach is offline, not a missing key', async () => {
  miss = null
  const page = await copyPageRead('a zzyzx keyed bear')
  assert.ok('found' in page && !page.found)
  assert.equal(asked.length, 1)
  miss = 'offline'
  answer = () => new Response('', { status: 500 })
  now += 3_600_000
  assert.deepEqual(await copyPageRead('a zzyzx offline bear'), { offline: true })
  assert.equal(await copyLookup('item', 'Zzyzx Offline Ring'), 'unchecked')
  assert.ok(existsSync(userData))
})

test('the lines to add to a quest page hold the values typed on the row, and say what the page said', () => {
  const c = questShippedCopy({ ...ROW, edit: { fields: { 'Minimum Level': '46', 'Quest Giver': 'Other Guy' } } }, { page: 'Zzyzx Errand', guide: GUIDE, entry: ENTRY })
  assert.match(c.text, /Minimum Level: '''\n\| 46/)
  assert.match(c.text, /Quest Giver: '''\n\| Other Guy/)
  assert.ok(c.changes.includes('Minimum Level: 46 (your edit)') && c.changes.includes('Quest Giver: Other Guy (your edit; the page said Marda)'))
})
