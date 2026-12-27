// inventory/useCleanupWorld.ts — WHAT THE CLEANUP JUDGE READS, GATHERED (fork #59; shared/cleanup/types.ts `CleanupWorld`):
// the held items, the Best in slot tab's own choices and inputs, quests, tradeskills, collections and spells, each from the
// app's one reader of it. Nothing is worked out here but the sheets, and those are kept until what they read moves.

import { useMemo } from 'react'
import type { ClassAbbr } from '@shared/classCombo'
import { craftChain, type CraftChain } from '@shared/cleanup/craftChain'
import { baseOf } from '@shared/cleanup/copies'
import { pieceBook } from '@shared/cleanup/pieceBook'
import { rewardNames } from '@shared/cleanup/questFacts'
import { cleanupSteps, type Cleanup } from '@shared/cleanup/rows'
import { resistBoards, sheetSteps, type CleanupBoard, type SheetAnswer } from '@shared/cleanup/sheets'
import type { CleanupRules, CleanupSpell, CleanupWorld } from '@shared/cleanup/types'
import type { ItemRowFacts } from '@shared/itemUse'
import { itemTierKey } from '@shared/itemStats'
import { ITEM_UPGRADE_BASE } from '@shared/itemUpgrade'
import { lockList } from '@shared/planner/bisLocks'
import type { GearRow } from '@shared/planner/gear'
import { itemHasteRoom } from '@shared/planner/statCaps'
import { defaultBoard } from '@shared/planner/tierDefaults'
import type { TierSetup } from '@shared/planner/tierChips'
import { buildTierModel, type TierModel } from '@shared/planner/tierWeights'
import type { PlanSlotId } from '@shared/planner/types'
import { epicOwnersOf, epicShortName } from '@shared/quests/questEpicKeep'
import { foldName } from '@shared/spellKey'
import type { Steps } from '@shared/steps'
import { isKnown } from '@shared/spellSetKnown'
import { tradeskillLevel } from '@shared/tradeskillBook'
import type { Tradeskill } from '@shared/tradeskills'
import { cleanupOffers, type CleanupOffers } from '@shared/cleanup/offers'
import { kept, type Kept } from '../../lib/kept'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { useSteps } from '../../lib/useSteps'
import { useBookSigns } from '../collections/useCollected'
import { activeSetup, readSavedBoards, type BisPrefs } from '../gear/bisPrefs'
import { useExcludedItems } from '../gear/excludedItems'
import { useGearCompare, useGearOwnership } from '../gear/gearData'
import { wornName } from '../gear/gearCompare'
import { useLockedItems } from '../gear/lockedItems'
import { useBisInputs } from '../gear/useBisSheet'
import { useBisPrefs } from '../gear/useBisData'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { useEpicOwners } from '../quests/questEpicKeepData'
import { useKnownSpells } from '../spells/useSpellSetSuggestInputs'
import { useBookIndex, useSkillLevels } from '../tradeskills/tradeskillData'
import { useCleanupQuests } from './cleanupQuests'
import type { JudgedItem, PlanReads } from './heldItems'
import { keepName, type HeldMarks } from './keepMarks'
import { useItemFacts, type HeldItemsState } from './useHeldItems'

const CHAIN: Kept<CraftChain | null> = { last: null }
const SHEETS: Kept<SheetAnswer> = { last: null }
const CLEANUP: Kept<CleanupAnswer> = { last: null }
/** a model for each class the player keeps gear for, while the gear data and the level stand */
const CLASS_MODELS: Kept<Map<ClassAbbr, TierModel>> = { last: null }
const NO_NAMES: readonly string[] = []

/** What the sheets read of the held list: a Keep pressed changes none of it. */
const heldText = (held: readonly JudgedItem[]): string => held.map((h) => `${h.id}:${String(h.count)}:${h.mark === 'junk' ? 'junk' : ''}`).join('\n')

type GearInputs = ReturnType<typeof useBisInputs>

function classBoards(x: GearInputs, level: number, extra: readonly ClassAbbr[]): CleanupBoard[] {
  const models = kept(CLASS_MODELS, [x.rows, level], () => new Map<ClassAbbr, TierModel>())
  return extra.map((c) => {
    const model = models.get(c) ?? buildTierModel(x.rows, [c], level)
    models.set(c, model)
    return { verdict: { code: 'classGear', x: c }, setup: { board: defaultBoard('classes', [c]), step: 4, split: false, caps: {} }, model, classes: [c] }
  })
}

function boardsOf(x: GearInputs, prefs: BisPrefs, setup: TierSetup, extra: readonly ClassAbbr[]): CleanupBoard[] {
  const { classes } = x.classes
  const others = classBoards(x, prefs.level, extra)
  if (classes.length === 0) return others
  const mine = { model: x.model, classes }
  return [{ verdict: { code: 'sheet' }, setup, active: true, ...mine }, ...readSavedBoards().map((s) => ({ verdict: { code: 'savedList' as const, x: s.name }, setup: s, ...mine })), ...resistBoards(x.model, classes), ...others]
}

export interface CleanupGear {
  gearOf: CleanupWorld['gearOf']
  setups: readonly TierSetup[]
  /** null while they are worked out */
  sheets: SheetAnswer | null
  classes: readonly ClassAbbr[]
  deity: string | null
  prefs: BisPrefs
  locked: ReadonlySet<string>
  excluded: ReadonlySet<string>
}

/** Best in slot's own choices and what its sheets use of the held gear; null while the gear data loads. */
function useCleanupGear(held: readonly JudgedItem[], extra: readonly ClassAbbr[]): CleanupGear | null {
  const [prefs] = useBisPrefs()
  const x = useBisInputs(prefs)
  const { rows, ready, classes, statCaps, outside, deity } = x
  const compare = useGearCompare(rows, ITEM_UPGRADE_BASE)
  const excluded = useExcludedItems().keys
  const { locks } = useLockedItems()
  const locked = useMemo(() => new Set(lockList(locks).map((l) => l.key)), [locks])
  const text = useMemo(() => heldText(held), [held])
  const setup = activeSetup(prefs, classes.classes)
  const gearOf = (item: string): GearRow | undefined => compare.byKey.get(itemTierKey(item))
  const hasteRoom = itemHasteRoom(prefs.level, prefs.spellHaste)
  const mine = classes.classes.join(' ')
  const key = [text, compare, x.model, mine, extra.join(' '), JSON.stringify(setup), JSON.stringify(readSavedBoards()), deity, excluded, hasteRoom, JSON.stringify(statCaps), JSON.stringify(outside.total)]
  const start = function* (): Steps<SheetAnswer> {
    const worn = new Map<PlanSlotId, string>([...compare.equipped].map(([cell, host]) => [cell, wornName({ name: host.name, tier: host.tier })]))
    return yield* sheetSteps({ held, gearOf, deity, boards: boardsOf(x, prefs, setup, extra), excluded, hasteRoom, statCaps, outside: outside.total, worn })
  }
  const loaded = ready && compare.ready && rows.length > 0
  // the sheets of a moment ago serve until the next ones are ready, while the held list is the same
  const sheets = useSteps(SHEETS, key, loaded ? start : null) ?? (SHEETS.last?.key[0] === text ? SHEETS.last.value : null)
  if (!loaded) return null
  return { gearOf, setups: [setup, ...readSavedBoards()], sheets, classes: classes.classes, deity, prefs, locked, excluded }
}

/** What a scroll's spell is to the player: the classes that cast it, and whether it is in their book. */
function useSpellWords(): (name: string) => CleanupSpell {
  const { known, exported } = useKnownSpells(useObservedSpellRanks())
  const data = useLevelUnlocks()
  return useMemo(() => {
    const classes = new Map(data.spells.map((s) => [foldName(s.name), s.at.map((a) => a.cls)]))
    // seen in the log it is in the book; not seen says nothing without the spellbook export
    return (name) => ({ classes: classes.get(foldName(name)) ?? null, known: known !== null && isKnown(name, known) ? true : exported ? false : null })
  }, [known, exported, data])
}

interface SkillReader {
  /** the player's own level where they set one, else the log's */
  skill: CleanupWorld['skill']
  /** the log's */
  logged: (t: Tradeskill) => number | undefined
}

function useSkill(rules: CleanupRules): SkillReader {
  const { rows } = useSkillLevels()
  return useMemo(() => {
    const logged = (t: Tradeskill): number | undefined => tradeskillLevel(rows, t) ?? undefined
    return { logged, skill: (t) => rules.skills.get(t) ?? logged(t) }
  }, [rows, rules])
}

function usePieces(): Pick<CleanupWorld, 'piece' | 'piecesKnown'> | null {
  const { catalogue, ready, pageDone, filed } = useBookSigns()
  const { collected } = useGearOwnership()
  return useMemo(() => (ready ? { piece: pieceBook(catalogue, { collected, pageDone, filed }), piecesKnown: catalogue.items.length > 0 } : null), [ready, catalogue, collected, pageDone, filed])
}

export interface CleanupAnswer extends Cleanup {
  offers: CleanupOffers
}

export interface CleanupState {
  /** null while something it reads is still loading */
  answer: CleanupAnswer | null
  gear: CleanupGear | null
  /** the searched names whose facts have arrived */
  asked: readonly string[]
}

/** Item names as the item data asks for them, and the rewards of the quests they are for. */
function useFactsFor(names: readonly string[], quest: CleanupWorld['quest'] | null): ReadonlyMap<string, ItemRowFacts> | null {
  const facts = useItemFacts(names)
  const rewards = useMemo(() => (facts === null || quest === null ? NO_NAMES : rewardNames(names, facts, quest)), [names, facts, quest])
  const more = useItemFacts(rewards)
  return facts === null || quest === null ? null : more
}

type Loaded<T> = { [K in keyof T]: NonNullable<T[K]> }

/** The parts once every one has loaded. */
const allOf = <T extends object>(parts: T): Loaded<T> | null => (Object.values(parts).some((p) => p === null) ? null : (parts as Loaded<T>))

interface Sources {
  facts: ReadonlyMap<string, ItemRowFacts>
  quest: CleanupWorld['quest']
  gear: CleanupGear
  sheets: SheetAnswer
  pieces: Pick<CleanupWorld, 'piece' | 'piecesKnown'>
  chain: CraftChain
  reads: PlanReads
}

interface Own extends Pick<CleanupWorld, 'skill' | 'spell' | 'rules'> {
  held: readonly JudgedItem[]
  epics: ReturnType<typeof useEpicOwners>
  marks: HeldMarks
}

/** The judge over all of it, a slice at a time. */
function* answerSteps({ facts, quest, gear, sheets, pieces, chain, reads }: Sources, { held, epics, marks, skill, spell, rules }: Own, logged: SkillReader['logged']): Steps<CleanupAnswer> {
  const keyIn = (set: ReadonlySet<string>) => (item: string): boolean => set.has(itemTierKey(baseOf(item)))
  const world: CleanupWorld = {
    held,
    factsOf: (item) => facts.get(item),
    gearOf: gear.gearOf,
    classes: gear.classes,
    deity: gear.deity,
    setups: gear.setups,
    sheetUse: sheets.use,
    wornTwice: sheets.twice,
    quest,
    epicsOf: (item) => epicOwnersOf(epics, item).map((e) => epicShortName(e.short).replace(/ Epic$/, '')),
    planned: reads.plan,
    wished: reads.wished,
    locked: keyIn(gear.locked),
    excluded: keyIn(gear.excluded),
    kept: (name) => marks.keep.has(keepName(name)),
    chain,
    skill,
    ...pieces,
    spell,
    rules
  }
  const { rows, ask } = yield* cleanupSteps(world)
  return { rows, ask, offers: cleanupOffers(rows, world, logged) }
}

/** `asked`: the names a search found beyond what is held, whose answers are wanted too. */
export function useCleanup(state: HeldItemsState, rules: CleanupRules, asked: readonly string[]): CleanupState {
  const { items: held, judged, keep, reads } = state
  const quest = useCleanupQuests()
  const epics = useEpicOwners()
  const gear = useCleanupGear(held, rules.classes)
  const pieces = usePieces()
  const spell = useSpellWords()
  const { skill, logged } = useSkill(rules)
  const book = useBookIndex(false)
  const chain = kept(CHAIN, [book], () => (book === null ? null : craftChain(book)))
  const names = useMemo(() => [...new Set(held.map((h) => h.item))], [held])
  const facts = useFactsFor(names, quest)
  const more = useFactsFor(asked, quest)
  const { marks } = keep
  const text = useMemo(() => heldText(held), [held])
  const from = judged ? allOf({ facts, quest, gear, sheets: gear?.sheets ?? null, pieces, chain, reads }) : null
  const start = from === null ? null : () => answerSteps(from, { held, epics, marks, skill, spell, rules }, logged)
  const now = useSteps(CLEANUP, [text, held, facts, quest, gear?.sheets, gear?.locked, pieces, spell, skill, chain, reads, rules, marks, epics], start)
  // a Keep or a setting pressed: the list stands until its next answer is ready
  const answer = now ?? (CLEANUP.last?.key[0] === text ? CLEANUP.last.value : null)
  return { answer, gear, asked: answer === null || more === null ? NO_NAMES : asked }
}
