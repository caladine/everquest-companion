// cleanup/pieces.ts — A COLLECTION PIECE (fork #59; the owner, 2026-12-27: "make sure people's collections are nor counted
// in the destroy", "if they have indocite boots in the dragon horde, and not in their collection, they should move it to
// collection", "If they have in collection and horde they should combine together or destroy the lower of the two"). Pure.

import { BEYOND_LEVEL } from '../moteCalc'
import type { Verdict } from './reasons'
import type { CleanupPiece } from './types'

/**
 * THE ONE SWITCH. Loot merges into a collected piece by itself; whether a player can merge one in BY HAND nobody has
 * shown yet, so a copy of a collected piece says "Check your collection". Once the owner confirms it in game, true makes
 * it Combine.
 */
export const HAND_MERGE_INTO_COLLECTION_PROVEN = false as boolean

/** What to do with a loose copy, off what the book holds. `copies`: how many are loose in all. */
export function pieceVerdict(piece: CleanupPiece, copies: number, handMerge = HAND_MERGE_INTO_COLLECTION_PROVEN): Verdict {
  if (piece.inBook === 'maybe') return { code: 'pieceMaybe' }
  if (piece.inBook === 'no') return copies > 1 ? { code: 'mergeCollect', n: copies } : { code: 'collect' }
  if (piece.tier !== undefined && piece.tier >= BEYOND_LEVEL) return { code: 'pieceCapped', n: piece.tier }
  return { code: handMerge ? 'mergeInto' : 'pieceBoth' }
}
