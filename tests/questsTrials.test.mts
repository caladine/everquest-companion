// questsTrials — the "Trials of Cabilis" tag (shared/quests/questTrials.ts; Malkil 2026-12-18): the curated list, the
// browse chip and row label, and the "Currently Unknown" end of a trial whose last steps the wiki does not give.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EMPTY_QUEST_FILTERS, browseQuests, questClassSet, questFiltersActive, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import { CABILIS_TRIALS, cabilisTrialOf, cabilisTrialUnknown, isCabilisTrial } from '../src/shared/quests/questTrials'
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
  assert.equal(u?.text, 'The wiki does not give the steps for Skyiron Cudgel of the Ancients yet. The steps above are the ones it gives.')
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
