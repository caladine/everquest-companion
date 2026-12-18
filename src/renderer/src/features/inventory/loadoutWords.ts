// inventory/loadoutWords.ts — every sentence the Inventory tab says about loadouts (fork #43), in one place so the
// warnings the owner asked for read the same on the card, in the list and on the hover (tests/loadoutGear.test.mts
// pins them). Pure: dates through lib/formatDate.

import { SHEET_SLOTS } from '../../../../shared/characterSheet'
import { classLabel, staleReason, unfiledLoadouts, STALE_DAYS, type Loadout, type LoadoutGearState, type LoadoutGuess, type LoadoutTag, type PendingExport } from '../../../../shared/loadoutGear'
import { formatAge, formatDateTime } from '../../lib/formatDate'

/** On every pending card (owner, 2026-12-18: "make sure there are warnings"). */
export const PENDING_WARNING = "Check this is the loadout you're wearing. The app can't see loadout swaps."

/** Beside the tags: where they come from, and that the app touches nothing. */
export const TAGS_NOTE = 'Tags come from your last export of each loadout. Before destroying an item, check it in game. The app never deletes or moves anything.'

/** A loadout with no export filed under it yet. */
export const NO_SNAPSHOT = 'No export filed yet, so none of its gear is tagged.'

/** How to give a loadout its gear. */
export const HOW_TO_FILE = 'To save a loadout\'s gear: switch to it in game, type /who, then /outputfile inventory, and file the export here.'

const SLOT_LABEL = new Map(SHEET_SLOTS.map((s) => [s.id, s.label]))
export const slotLabel = (id: string): string => SLOT_LABEL.get(id) ?? id

/** "export of 12/18/2026, 12:40:00 AM (2d ago)": when the snapshot was taken, so a stale one reads stale. */
export const asOf = (at: number, now: number): string => `export of ${formatDateTime(at)} (${formatAge(at, now)})`

/** A loadout's name with its classes and race, as the `/who` behind its last export spelled them. */
export function loadoutTitle(l: Loadout): string {
  const who = [classLabel(l.classes), l.race ?? ''].filter((w) => w !== '').join(', ')
  return who === '' ? l.name : `${l.name} (${who})`
}

/** The stale warning for a loadout's snapshot, or null (older than an unfiled export of its classes, or STALE_DAYS). */
export function staleWords(state: LoadoutGearState, l: Loadout, now: number): string | null {
  const why = staleReason(state, l, now)
  if (why === null) return null
  if (why.kind === 'newer') return `Check: an unfiled export of ${classLabel(l.classes)} from ${formatDateTime(why.at)} is newer.`
  return `Check: ${String(why.days)} days old (stale after ${String(STALE_DAYS)}).`
}

/** What a pending card says about the export's `/who`. */
export function whoWords(p: PendingExport): string {
  if (p.who === undefined) return 'No /who of yours found before this export.'
  const race = p.who.race === undefined ? '' : `, ${p.who.race}`
  const gap = Math.max(0, p.at - p.who.at)
  const when = gap < 90_000 ? 'just before it' : `${formatAge(p.who.at, p.at).replace(' ago', '')} before it`
  return `/who ${when}: ${classLabel(p.who.classes)}${race}.`
}

/** Why the card pre-selected what it did. */
export function guessWords(g: LoadoutGuess, state: LoadoutGearState): string {
  const name = (id: string): string => state.loadouts.find((l) => l.id === id)?.name ?? 'that loadout'
  if (g.kind === 'gear') return `Picked because ${String(g.match)} of ${String(g.of)} slots match ${name(g.id)}'s last export.`
  if (g.kind === 'who') return `Picked because the /who classes match ${name(g.id)}.`
  return 'No saved loadout matches, so a new one is suggested.'
}

/** The hover of an Equipped in cell: who wears it and how old each look is, who was not checked, and the note. */
export function loadoutsHover(tags: readonly LoadoutTag[], state: LoadoutGearState, now: number): string | undefined {
  if (state.loadouts.length === 0) return undefined
  const byId = new Map(state.loadouts.map((l) => [l.id, l]))
  const worn = tags.map((t) => {
    const l = byId.get(t.id)
    const stale = l === undefined ? null : staleWords(state, l, now)
    const where = [...new Set(t.slots.map(slotLabel))].join(', ')
    return `${t.classes === '' ? t.label : `${t.label} (${t.classes})`}: ${where}, ${asOf(t.at, now)}${stale === null ? '' : `. ${stale}`}`
  })
  const unchecked = unfiledLoadouts(state).map((l) => `${l.name}: not checked. ${NO_SNAPSHOT}`)
  const head = worn.length > 0 ? ['Equipped in these loadouts, as their last export showed:', ...worn] : ['No saved loadout had it equipped in its last export.']
  return [...head, ...unchecked, '', TAGS_NOTE].join('\n')
}
