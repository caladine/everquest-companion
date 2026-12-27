// cleanup/reasons.ts — THE ONE TABLE OF REASONS of the Inventory tab's Cleanup (fork #59; requirements/inventory.md):
// every answer the judge can give, which group it puts an item in, the heading it folds under in Check first, what to do,
// and the few words said for it. `{x}` and `{n}` are the reason's own name and number; `{s}` is the plural of `{n}`. Pure.

export type CleanGroup = 'safe' | 'free' | 'check' | 'use'

export type CleanAct = 'sell' | 'either' | 'destroy' | 'collect' | 'combine' | 'upgrade' | 'move' | 'wear' | 'check' | 'save' | 'keep'

export const ACT_LABEL: Readonly<Record<CleanAct, string>> = {
  sell: 'Sell',
  either: 'Sell or destroy',
  destroy: 'Destroy',
  collect: 'Collect',
  combine: 'Combine',
  upgrade: 'Upgrade',
  move: 'Move',
  wear: 'Wear',
  check: 'Check',
  save: 'Save exaltation',
  keep: 'Has a use'
}

export const GROUP_LABEL: Readonly<Record<CleanGroup, string>> = {
  safe: 'Safe to get rid of',
  free: 'Free space, lose nothing',
  check: 'Check first',
  use: 'Has a use'
}

/** What Check first folds its items under, in order. */
export const CHECK_HEADINGS = {
  save: 'Save its exaltation first',
  piece: 'Collection piece, check your collection',
  none: 'No use found',
  level: 'Tradeskill level not known',
  raid: 'Raid drop or rare',
  epic: 'Epic item',
  quest: 'Quest not clear',
  recipe: 'Recipe not clear',
  gear: 'Gear, a close call',
  gem: 'Exaltation, a close call',
  page: 'Wiki page to read',
  place: 'Expansion or zone not known'
} as const
export type CheckHeading = keyof typeof CHECK_HEADINGS

interface Reason {
  group: CleanGroup
  why: string
  heading?: CheckHeading
  act?: CleanAct
  /** its words after another reason, where the plain ones would read as said of the item */
  after?: string
}

const safe = (why: string, after?: string): Reason => ({ group: 'safe', why, ...(after === undefined ? {} : { after }) })
const free = (act: CleanAct, why: string): Reason => ({ group: 'free', act, why })
const check = (heading: CheckHeading, why: string, act: CleanAct = 'check'): Reason => ({ group: 'check', heading, why, act })
const use = (why: string, act: CleanAct = 'keep'): Reason => ({ group: 'use', why, act })

export const REASONS = {
  // ---- safe: every question was asked and every answer is clear
  beaten: safe('Beaten by {x}'),
  trivial: safe('Only trivial recipes'),
  otherClass: safe('Not your class', 'quest not for your class'),
  notSkill: safe('Not your tradeskill'),
  questDone: safe('Quest done'),
  rewardBeaten: safe('Reward beaten', 'quest reward beaten'),
  rewardHave: safe('You have the reward', 'you have the quest reward'),
  spellKnown: safe('In your spellbook'),
  pieceCapped: safe('Your collection has it at +{n}'),
  effectHave: safe('Have {x}'),
  // ---- free: space without losing anything
  collect: free('collect', 'Not in your collection'),
  collectNew: free('collect', 'A collection piece you do not have'),
  mergeCollect: free('combine', '{n} copies, then collect'),
  mergeInto: free('combine', 'Into the one in your collection'),
  spares: free('upgrade', '{n} spare{s} for your +{x}'),
  stacks: free('combine', '{n} stacks into {x}'),
  depot: free('move', 'To Tradeskill Depot'),
  // ---- check first
  save: check('save', '{x}', 'save'),
  twin: check('save', 'Its twin needs saving first'),
  pieceMaybe: check('piece', 'Check your collection'),
  pieceBoth: check('piece', 'Also in your collection'),
  pieceLeads: check('piece', 'Leads to a collection piece'),
  piecesUnread: check('piece', 'Collections not read'),
  none: check('none', 'No use found'),
  alike: check('none', 'Similar items have a use'),
  levelUnset: check('level', '{x} level not known'),
  raid: check('raid', 'Raid drop'),
  lone: check('raid', 'Rare, only {x}'),
  epic: check('epic', 'Epic item, {x}'),
  questUnclear: check('quest', 'Quest reward unclear'),
  questSet: check('quest', 'Part of a quest set'),
  questRepeat: check('quest', 'Quest can be repeated'),
  questChain: check('quest', 'Its reward has a use'),
  questFlag: check('quest', 'For an unknown quest'),
  madeQuest: check('quest', 'Makes a quest item'),
  unrated: check('recipe', '{x} recipe not rated'),
  recipeUnclear: check('recipe', 'Recipe unclear'),
  makes: check('recipe', 'Makes {x}'),
  close: check('gear', 'Best at one number'),
  closeNew: check('gear', 'May beat what you have'),
  levelOnly: check('gear', 'Beaten only by level'),
  gearClass: check('gear', 'For {x}'),
  noClasses: check('gear', 'Your classes are not known'),
  modLost: check('gear', 'Has {x}'),
  effectLost: check('gear', '{x} is lost'),
  excluded: check('gear', 'You Excluded it'),
  ammo: check('gear', 'Ammunition'),
  tool: check('gear', 'A tool or an instrument'),
  raised: check('gear', 'You raised it to +{n}'),
  toppedOut: check('gear', '{n} spare{s} of a +{x}'),
  noMerge: check('gear', '{n} spare{s}, cannot merge'),
  effectLoose: check('gem', '{x} not in use'),
  effectTwo: check('gem', 'Same exaltation twice'),
  effectProc: check('gem', 'Both hands can use it'),
  effectClass: check('gem', 'For {x}'),
  note: check('page', 'Read its wiki note'),
  unfinished: check('page', 'Unfinished wiki page'),
  temporary: check('page', 'Temporary item'),
  food: check('page', 'Food or drink'),
  effectToo: check('page', 'It has an effect'),
  unknown: check('page', 'Not known to the app'),
  noSource: check('page', 'Source not known'),
  spellUnsure: check('page', 'Spellbook not read'),
  spellClass: check('page', 'A spell for {x}'),
  noEra: check('place', 'Expansion not known'),
  noZone: check('place', 'Drop zone not known'),
  // ---- has a use
  worn: use('Worn'),
  wear: use('Beats {x}', 'wear'),
  kept: use('You keep it'),
  locked: use('Locked in Best in slot'),
  loadout: use('In your loadout {x}'),
  wished: use('On your wish list'),
  planned: use('For a quest you planned'),
  sheet: use('On your Best in slot sheet'),
  savedList: use('On your saved list {x}'),
  resistSet: use('In your best {x} resist set'),
  classGear: use('For your {x} gear'),
  questGives: use('A quest gives {x}'),
  questTodo: use('For {x}'),
  raises: use('{x}, still raises you'),
  tradeKept: use('You keep tradeskill items'),
  eraKept: use('You keep {x} items'),
  raidKept: use('You keep raid drops'),
  zoneKept: use('You keep items from {x}'),
  effectKept: use('You keep {x}'),
  bag: use('A bag'),
  upgradeItem: use('Upgrades items'),
  hasEffect: use('It has an effect'),
  spellNew: use('Not in your spellbook'),
  ornament: use('An ornament'),
  bestEffect: use('Your best {x}'),
  spareUse: use('Spare')
} as const satisfies Record<string, Reason>

export type ReasonCode = keyof typeof REASONS

/** One answer: its reason, and what its words name. */
export interface Verdict {
  code: ReasonCode
  x?: string
  n?: number
  /** what became of its quest or recipe, after the first reason: "Not your class, only trivial recipes" */
  also?: ReasonCode
}

export const reasonOf = (code: ReasonCode): Reason => REASONS[code]
export const groupOf = (v: Verdict): CleanGroup => REASONS[v.code].group

const fill = (text: string, v: Verdict): string =>
  text.replace('{x}', v.x ?? '').replace('{n}', String(v.n ?? 0)).replace('{s}', v.n === 1 ? '' : 's')

/** The verdict in a few words. */
export function whyWords(v: Verdict): string {
  const first = fill(REASONS[v.code].why, v)
  if (v.also === undefined) return first
  const also: Reason = REASONS[v.also]
  const second = fill(also.after ?? also.why, v)
  return `${first}, ${second.charAt(0).toLowerCase()}${second.slice(1)}`
}
