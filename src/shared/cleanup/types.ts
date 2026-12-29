// cleanup/types.ts — WHAT THE CLEANUP JUDGE READS (fork #59): one world of facts the app already holds, handed in by the
// view (renderer/features/inventory/useCleanupWorld.ts) or a test. Pure shapes.

import type { ClassAbbr } from '../classCombo'
import type { ItemRowFacts } from '../itemUse'
import type { PriceFacts } from '../itemPrice'
import type { Era } from '../planner/era'
import type { GearRow } from '../planner/gear'
import type { TierSetup } from '../planner/tierChips'
import type { Tradeskill } from '../tradeskills'
import type { CraftChain } from './craftChain'
import type { Verdict } from './reasons'

/** One item in one place, as the Inventory tab lists it (`JudgedItem` satisfies it). */
export interface CleanupHeld {
  id: string
  /** as the export writes it */
  name: string
  /** the name with its ` +N`, without the export's other marks */
  item: string
  lane: string
  count: number
  spots: readonly string[]
  stacks: readonly number[]
  gem?: 'Exaltation' | 'Ornament'
  mark?: 'keep' | 'junk' | undefined
  loadouts?: readonly { label: string }[]
  merge?: { stacks: number; fewest: number }
  prices?: PriceFacts
}

/** A quest as the judge needs it (questFacts.ts builds it off the Quests tab's data). */
export interface CleanupQuest {
  name: string
  /** the classes it is for; null when its page does not say; 'all' for every class */
  classes: ReadonlySet<ClassAbbr> | 'all' | null
  rewards: readonly string[]
  repeat: boolean
  /** its page is a set of quests, so one item done says nothing of the rest */
  set: boolean
  epic: boolean
  done: boolean
}

/** A collection piece and what is known of the copy in the book. */
export interface CleanupPiece {
  page: string
  book: string
  /** 'maybe': its page was completed once, or the log filed one before the export that names it again */
  inBook: 'yes' | 'maybe' | 'no'
  /** the collected copy's +N, when an export or the log stated it */
  tier?: number
}

export interface CleanupSpell {
  /** null: nothing says which classes cast it */
  classes: readonly ClassAbbr[] | null
  /** null: no spellbook export to read */
  known: boolean | null
}

/** The player's standing choices (choices.ts reads them from their marks). */
export interface CleanupRules {
  /** a level typed, or 'no' for "not mine"; absent: the log's, else not known */
  skills: ReadonlyMap<Tradeskill, number | 'no'>
  quests: boolean
  trade: boolean
  raid: boolean
  eras: ReadonlySet<Era>
  /** lowercased */
  zones: ReadonlySet<string>
  /** effect families, lowercased */
  effects: ReadonlySet<string>
  /** gear for these classes counts beside the character's own */
  classes: readonly ClassAbbr[]
}

export interface CleanupWorld {
  held: readonly CleanupHeld[]
  /** what the item data says; undefined while not read */
  factsOf: (item: string) => ItemRowFacts | undefined
  /** the gear index's row, by the item's name without its ` +N` */
  gearOf: (item: string) => GearRow | undefined
  /** the character's classes; empty: not known */
  classes: readonly ClassAbbr[]
  deity: string | null
  /** the boards whose stats count: the one in use, then the saved lists */
  setups: readonly TierSetup[]
  /** copy id -> why a Best in slot sheet over what is held uses it (sheets.ts) */
  sheetUse: ReadonlyMap<string, Verdict>
  /** items that a sheet wears twice */
  wornTwice: ReadonlySet<string>
  quest: (name: string) => CleanupQuest | undefined
  /** the epics that take the item, in short words: "Cleric" */
  epicsOf: (item: string) => readonly string[]
  /** a Quests tab plan or the epic keep list reads it */
  planned: (item: string) => boolean
  wished: (item: string) => boolean
  locked: (item: string) => boolean
  excluded: (item: string) => boolean
  /** the player's Keep, by the item's name without its ` +N`, or an exaltation's own name */
  kept: (name: string) => boolean
  chain: CraftChain
  /** the character's level in a tradeskill, settings first */
  skill: (t: Tradeskill) => number | 'no' | undefined
  piece: (item: string) => CleanupPiece | undefined
  /** false: the game's collection files were not read, so nothing says what is a piece */
  piecesKnown: boolean
  spell: (name: string) => CleanupSpell | undefined
  rules: CleanupRules
}
