// tests/cleanupWorld.mts — the Cleanup judge's world (shared/cleanup) over the app's own committed data: the real items,
// recipes, quests and epics, with a made-up character. Read by cleanupJudge.test.mts and cleanupSweep.mts.

import { readFileSync } from 'node:fs'
import type { ClassAbbr } from '../src/shared/classCombo'
import type { CarryRow } from '../src/shared/carryAll'
import { NO_RULES } from '../src/shared/cleanup/choices'
import { cleanup, type Cleanup } from '../src/shared/cleanup/rows'
import { craftChain, type CraftChain } from '../src/shared/cleanup/craftChain'
import { questFacts } from '../src/shared/cleanup/questFacts'
import { resistBoards, sheetUse, type CleanupBoard } from '../src/shared/cleanup/sheets'
import type { CleanupPiece, CleanupRules, CleanupSpell, CleanupWorld } from '../src/shared/cleanup/types'
import type { ItemRowFacts } from '../src/shared/itemUse'
import { itemHasteRoom } from '../src/shared/planner/statCaps'
import type { GearRow } from '../src/shared/planner/gear'
import { defaultBoard } from '../src/shared/planner/tierDefaults'
import type { TierSetup } from '../src/shared/planner/tierChips'
import { buildTierModel, type TierModel } from '../src/shared/planner/tierWeights'
import type { PlanSlotId } from '../src/shared/planner/types'
import { questKey } from '../src/shared/poskyKey'
import { sourceItemKey } from '../src/shared/itemSources'
import { epicOwnersIndex, epicOwnersOf, epicShortName, questEpicList } from '../src/shared/quests/questEpicKeep'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import { indexBook } from '../src/shared/tradeskillBook'
import type { Tradeskill } from '../src/shared/tradeskills'
import type { PoskyQuest, QuestEntry } from '../src/shared/types'
import { itemDb, itemDbRecords } from '../src/main/itemLookup'
import { itemRowFacts } from '../src/main/itemRowFacts'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { buildTradeskillBook } from '../src/main/tradeskillBook'
import { readCorpus } from '../src/main/data/corpusFiles'
import type { ItemDbFile } from '../src/main/itemsDb'
import { eraDerivations } from '../src/main/planner/indexCurrent'
import { heldItems, judge } from '../src/renderer/src/features/inventory/heldItems'
import { readHeldMarks } from '../src/renderer/src/features/inventory/keepMarks'

const json = (name: string): unknown => JSON.parse(readFileSync(new URL(`../src/renderer/src/data/eqlegends/${name}.json`, import.meta.url), 'utf8'))
const quests = (json('quests') as { quests: QuestEntry[] }).quests
const pack = loadQuestPack({ details: json('questDetails') as never, items: json('questItems') as never, npcs: json('questNpcs') as never, quests })
const sky = (json('posky') as { quests: PoskyQuest[] }).quests

export const gearRows: readonly GearRow[] = buildGearIndex(readCorpus('items') as ItemDbFile).rows
const gearByKey = new Map(gearRows.map((r) => [sourceItemKey(r.name), r]))
const epics = epicOwnersIndex(questEpicList({ quests, details: pack.details, items: pack.items, npcs: pack.npcs }))
const chain: CraftChain = craftChain(indexBook(buildTradeskillBook(itemDb(), eraDerivations(), [])))

/** Every item the app knows, by name. */
export const itemNames: readonly string[] = [...new Set(Object.values(itemDbRecords()).map((r) => r.name ?? r.page))]

const facts = new Map<string, ItemRowFacts>()
export function factsOf(name: string): ItemRowFacts {
  const had = facts.get(name) ?? itemRowFacts([name])[name]
  facts.set(name, had)
  return had
}

const models = new Map<string, TierModel>()
export function modelOf(classes: readonly ClassAbbr[]): TierModel {
  const key = classes.join(' ')
  const had = models.get(key) ?? buildTierModel(gearRows, classes, 60)
  models.set(key, had)
  return had
}

/** One held copy: `at` is the export's own lane. */
export interface Hold {
  name: string
  lane?: string
  count?: number
  loadout?: string
  mark?: 'keep' | 'junk'
  socketOf?: string
}

export interface Player {
  classes?: readonly ClassAbbr[]
  rules?: Partial<CleanupRules>
  kept?: readonly string[]
  excluded?: readonly string[]
  locked?: readonly string[]
  planned?: readonly string[]
  wished?: readonly string[]
  doneQuests?: readonly string[]
  skyDone?: readonly { className: string; name: string }[]
  pieces?: Readonly<Record<string, CleanupPiece>>
  piecesKnown?: boolean
  spells?: Readonly<Record<string, CleanupSpell>>
  /** a tradeskill level the log states; the settings' own go in `rules` */
  skills?: Partial<Record<Tradeskill, number>>
  saved?: readonly { name: string; setup: TierSetup }[]
  worn?: ReadonlyMap<PlanSlotId, string>
  /** leave the Best in slot sheets out */
  noSheets?: boolean
}

const carryRow = (h: Hold, i: number): CarryRow => ({ name: h.name, count: h.count ?? 1, lane: h.lane ?? 'bags', location: `Bag ${String(i)}`, itemId: 1000 + (i % 7), ...(h.socketOf === undefined ? {} : { socketOf: h.socketOf }) }) as CarryRow

export function worldOf(holds: readonly Hold[], p: Player = {}): CleanupWorld {
  const classes = p.classes ?? ['WAR', 'MNK', 'CLR']
  const rules: CleanupRules = { ...NO_RULES, ...p.rules }
  const marks = readHeldMarks(holds.flatMap((h) => (h.mark === undefined ? [] : [`${h.mark}:${h.name.toLowerCase()}`])))
  const held = heldItems(holds.map(carryRow)).map((it) => {
    const label = holds.find((h) => h.name === it.name && h.loadout !== undefined)?.loadout
    return { ...judge(it, factsOf(it.item), epics, marks), ...(label === undefined ? {} : { loadouts: [{ label }] as never }) }
  })
  const inList = (list: readonly string[] | undefined) => (name: string): boolean => (list ?? []).some((n) => sourceItemKey(n) === sourceItemKey(name))
  const setup: TierSetup = { board: defaultBoard('classes', classes), step: 4, split: false, caps: {} }
  const gearOf = (item: string): GearRow | undefined => gearByKey.get(sourceItemKey(item))
  const model = p.noSheets === true || classes.length === 0 ? undefined : modelOf(classes)
  const boards: CleanupBoard[] =
    model === undefined
      ? []
      : [
          { verdict: { code: 'sheet' }, setup, model, classes, active: true },
          ...(p.saved ?? []).map((s) => ({ verdict: { code: 'savedList' as const, x: s.name }, setup: s.setup, model, classes })),
          ...resistBoards(model, classes)
        ]
  const sheets = sheetUse({ held, gearOf, deity: null, boards, excluded: new Set((p.excluded ?? []).map(sourceItemKey)), hasteRoom: itemHasteRoom(60, 0), worn: p.worn ?? new Map() })
  const done = new Set(p.doneQuests ?? [])
  const skyDone = new Set((p.skyDone ?? []).map(questKey))
  return {
    held,
    factsOf,
    gearOf,
    classes,
    deity: null,
    setups: [setup, ...(p.saved ?? []).map((s) => s.setup)],
    sheetUse: sheets.use,
    wornTwice: sheets.twice,
    quest: questFacts({ quests, details: pack.details, sky, done: (page) => done.has(page), skyDone: (k) => skyDone.has(k) }),
    epicsOf: (item) => epicOwnersOf(epics, item).map((e) => epicShortName(e.short).replace(/ Epic$/, '')),
    planned: inList(p.planned),
    wished: inList(p.wished),
    locked: inList(p.locked),
    excluded: inList(p.excluded),
    kept: (name) => (p.kept ?? []).some((k) => k.toLowerCase() === name.toLowerCase()),
    chain,
    skill: (t) => rules.skills.get(t) ?? p.skills?.[t],
    piece: (item) => p.pieces?.[item],
    piecesKnown: p.piecesKnown ?? true,
    spell: (name) => p.spells?.[name],
    rules
  }
}

export const cleanupOf = (holds: readonly Hold[], p: Player = {}): Cleanup => cleanup(worldOf(holds, p))
