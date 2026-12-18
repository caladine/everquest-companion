// questsTrials — the "Trials of Cabilis" tag (shared/quests/questTrials.ts; Malkil 2026-12-18): the curated list, the
// browse chip and row label, and the "Currently Unknown" end of a trial whose last steps the wiki does not give.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EMPTY_QUEST_FILTERS, browseQuests, questClassSet, questFiltersActive, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import { CABILIS_TRIALS, cabilisTrialOf, cabilisTrialUnknown, isCabilisTrial, withCabilisTrialSteps } from '../src/shared/quests/questTrials'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questDone, questStepCount } from '../src/shared/quests/questGraphView'
import type { QuestDetailIndex } from '../src/shared/quests/types'
import { nodeTickKeys } from '../src/shared/quests/questProgressStore'
import type { QuestEntry } from '../src/shared/types'
import type { QuestDetail, QuestStep } from '../src/shared/quests/types'

const step = (order: number, receives?: string[]): QuestStep => ({ id: `s${String(order)}`, order, kind: 'give', text: `step ${String(order)}`, ...(receives ? { receives } : {}) })
const rewards = (...names: string[]): QuestEntry['rewards'] => names.map((name) => ({ name }))

test('the six trials, one per class, each keyed by its wiki page', () => {
  assert.deepEqual(
    CABILIS_TRIALS.map((t) => [t.cls, t.reward]),
    [
      ['WAR', 'Pride of the Legion'],
      ['SHD', 'Greenmist'],
      ['MNK', 'Whistling Fists'],
      ['SHM', 'Skyiron Cudgel of the Ancients'],
      ['NEC', 'Demi Lich Skullcap'],
      ['BST', 'Claw of the Spiritual Elder']
    ]
  )
  assert.equal(cabilisTrialOf('Monk Shackle Quests')?.reward, 'Whistling Fists')
  assert.equal(isCabilisTrial({ page: 'Monk Epic Quest' }), false)
})

test('every trial page is in the quest catalog, for its class', () => {
  const data = JSON.parse(readFileSync('src/renderer/src/data/eqlegends/quests.json', 'utf8')) as { quests: QuestEntry[] }
  for (const t of CABILIS_TRIALS) {
    const q = data.quests.find((x) => x.page === t.page)
    assert.ok(q, `${t.page} is in quests.json`)
    assert.deepEqual([...(questClassSet(q.classes) ?? [])], [t.cls], `${t.page} is for ${t.cls}`)
  }
})

test('the Trials of Cabilis chip keeps only the trials, and each trial row wears the tag', () => {
  const qs: QuestEntry[] = [
    { name: 'Warrior Pike Quests', page: 'Warrior Pike Quests', classes: ['Warrior'] },
    { name: 'Monk Epic Quest', page: 'Monk Epic Quest', eraTag: 'Epics', classes: ['Monk'] },
    { name: 'Bone Chips', page: 'Bone Chips' }
  ]
  const ctx = { details: {}, pins: [], myClasses: [], outOfEra: () => false }
  const all = browseQuests(qs, EMPTY_QUEST_FILTERS, ctx).rows
  assert.deepEqual(all.filter((r) => r.trial === true).map((r) => r.quest.page), ['Warrior Pike Quests'])
  assert.equal(all.find((r) => r.quest.page === 'Monk Epic Quest')?.epic, true)
  const trials = browseQuests(qs, { ...EMPTY_QUEST_FILTERS, trials: true }, ctx).rows
  assert.deepEqual(trials.map((r) => r.quest.page), ['Warrior Pike Quests'])
  // Stored, sanitized and counted like the other chips; an older store without the key reads as off.
  assert.equal(sanitizeQuestFilters({ trials: true }).trials, true)
  assert.equal(sanitizeQuestFilters({}).trials, false)
  assert.equal(questFiltersActive({ ...EMPTY_QUEST_FILTERS, trials: true }), true)
})

test('Currently Unknown: the page lists the reward but no step yields it, from the last tier a step yields', () => {
  // Warrior Pike Quests: steps reach Legionnaire's Mancatcher (#5); #6 to #8 are listed with no steps.
  const q = { page: 'Warrior Pike Quests', rewards: rewards("Partisan's Pike", 'Militia Pike', "Legionnaire's Mancatcher", "Champion's Mancatcher", 'Warlord Mancatcher', 'Pride of the Legion') }
  const detail: Pick<QuestDetail, 'steps'> = { steps: [step(0, ["Partisan's Pike"]), step(1, ['Militia Pike']), step(2, ["Legionnaire's Mancatcher"]), step(3)] }
  const u = cabilisTrialUnknown(q, detail)
  assert.deepEqual(u?.rewards, ["Champion's Mancatcher", 'Warlord Mancatcher', 'Pride of the Legion'])
  assert.match(u?.text ?? '', /Champion's Mancatcher, Warlord Mancatcher and Pride of the Legion/)
})

test('Currently Unknown: the page does not list the reward at all, so only the reward is unknown', () => {
  // Shaman Skull Quests: the page ends at Iron Cudgel of the Channeler, whose last step names no receipt; the
  // Channeler is not called unknown (its steps are there), only the Skyiron Cudgel the page never names.
  const q = { page: 'Shaman Skull Quests', rewards: rewards('Iron Cudgel of the Petitioner', 'Iron Cudgel of the Prophet', 'Iron Cudgel of the Channeler') }
  const u = cabilisTrialUnknown(q, { steps: [step(0, ['Iron Cudgel of the Prophet']), step(1)] })
  assert.deepEqual(u?.rewards, ['Skyiron Cudgel of the Ancients'])
  assert.equal(u?.text, "Currently Unknown: the wiki doesn't list the steps to Skyiron Cudgel of the Ancients yet. If you know them, add them to the wiki.")
})

test('no Currently Unknown once a step yields the reward (the wiki filled it in), nor on a quest that is no trial', () => {
  const q = { page: 'Necromancer Skullcap Quests', rewards: rewards('Necromancer Skullcap', 'Demi Lich Skullcap') }
  assert.equal(cabilisTrialUnknown(q, { steps: [step(0, ['necromancer skullcap']), step(1, ['Demi Lich Skullcap'])] }), undefined)
  assert.equal(cabilisTrialUnknown({ page: 'Bone Chips', rewards: [] }, { steps: [] }), undefined)
  // The page links the reward outside its reward list and no step yields it: the steps may be there, unread, so no
  // "the wiki does not give" (Claw of the Spiritual Elder Quest's rule reading, 4 of 45 steps, before its review).
  assert.equal(cabilisTrialUnknown({ page: 'Claw of the Spiritual Elder Quest', requiredItems: ['Claw of the Spiritual Elder'] }, { steps: [step(0)] }), undefined)
  // A trial with no detail at all still says what is unknown.
  assert.deepEqual(cabilisTrialUnknown({ page: 'Monk Shackle Quests' }, undefined)?.rewards, ['Whistling Fists'])
})

test('the Currently Unknown STEP: added after the last step, yielding the reward, marked end; derived, never twice', () => {
  const quests: QuestEntry[] = [
    { name: 'Monk Shackle Quests', page: 'Monk Shackle Quests', rewards: rewards('Shackle of Steel') },
    { name: "Crusader's Tests", page: "Crusader's Tests", rewards: rewards('Greenmist') },
    { name: 'Bone Chips', page: 'Bone Chips' }
  ]
  const details: QuestDetailIndex = {
    'Monk Shackle Quests': { pageId: 1, steps: [step(0), step(4, ['Shackle of Steel'])] },
    "Crusader's Tests": { pageId: 2, steps: [step(0, ['Greenmist'])] },
    'Bone Chips': { pageId: 3 }
  }
  const out = withCabilisTrialSteps(quests, details)
  const end = out['Monk Shackle Quests'].steps?.at(-1)
  assert.equal(end?.text, "Currently Unknown: the wiki doesn't list the steps to Whistling Fists yet. If you know them, add them to the wiki.")
  assert.deepEqual([end?.order, end?.kind, end?.receives, end?.end], [5, 'other', ['Whistling Fists'], true])
  assert.equal(out['Monk Shackle Quests'].pageId, 1, 'the rest of the detail kept')
  assert.equal(out["Crusader's Tests"], details["Crusader's Tests"], 'a trial whose steps reach its reward: untouched')
  assert.equal(out['Bone Chips'], details['Bone Chips'])
  assert.equal(details['Monk Shackle Quests'].steps?.length, 2, 'the input is not changed')
  assert.equal(withCabilisTrialSteps(quests, out)['Monk Shackle Quests'].steps?.length, 3, 'run again: no second step')
  assert.equal(withCabilisTrialSteps([quests[1]], { "Crusader's Tests": details["Crusader's Tests"] })["Crusader's Tests"], details["Crusader's Tests"])
})

test("on the shipped data the Currently Unknown step is each open trial's last box, and the trial is not done", () => {
  const rd = (p: string): unknown => JSON.parse(readFileSync(`src/renderer/src/data/eqlegends/${p}`, 'utf8'))
  const quests = (rd('quests.json') as { quests: QuestEntry[] }).quests
  const pack = loadQuestPack({ details: rd('questDetails.json'), items: rd('questItems.json'), npcs: rd('questNpcs.json'), quests })
  const details = withCabilisTrialSteps(quests, pack.details)
  const byPage = new Map(quests.map((q) => [q.page, q]))
  for (const t of CABILIS_TRIALS) {
    const q = byPage.get(t.page)
    assert.ok(q)
    const end = details[t.page]?.steps?.find((st) => st.end === true)
    const g = buildQuestGraph({ quests: [q], catalog: (p) => byPage.get(p), details, items: pack.items, npcs: pack.npcs, options: { countKey: questCountKey } })
    const root = g.byKey.get(g.questRoots[t.page])
    if (end === undefined) {
      assert.ok(!(root?.text ?? '').startsWith('Currently Unknown'), `${t.page}: no unknown step`)
      continue
    }
    // one root, the unknown step, which every other box comes before
    assert.deepEqual(g.questRootKeys[t.page]?.length, 1, `${t.page}: one end`)
    assert.ok(root?.text?.startsWith('Currently Unknown'), `${t.page}: the last box is the unknown step, not ${String(root?.text)}`)
    assert.deepEqual(root?.rewards, [t.reward])
    // everything else ticked by hand: still not done while the unknown box is open
    const ticks = Object.fromEntries(g.nodes.filter((n) => n.key !== root?.key).flatMap((n) => nodeTickKeys(n)).map((k) => [k, true]))
    const ticked = buildQuestGraph({ quests: [q], catalog: (p) => byPage.get(p), details, items: pack.items, npcs: pack.npcs, progress: { ticks, plan: [t.page], pins: [] }, options: { countKey: questCountKey } })
    assert.equal(questDone(ticked, t.page), false, `${t.page}: open while the unknown box is`)
    assert.ok(questStepCount(ticked).total > 1)
  }
})
