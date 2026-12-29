// cleanup/pieceBook.ts — WHICH ITEMS ARE COLLECTION PIECES, AND WHETHER THE BOOK HAS THEM (fork #59), off the game's own
// catalogue and what the app knows is collected (collections/view.ts). Pure.

import type { CollectionCatalogue } from '../collections/catalogue'
import type { CollectedItem } from '../collections/view'
import { ownershipKey } from '../planner/ownership'
import { itemBaseName } from '../itemStats'
import type { CleanupPiece } from './types'

export interface BookSigns {
  /** the pieces the book has (`collectedItems`) */
  collected: readonly CollectedItem[]
  /** the pages whose achievement is done */
  pageDone: ReadonlyMap<number, boolean>
  /** every piece the log ever filed, by `ownershipKey` */
  filed: ReadonlyMap<string, number>
}

export function pieceBook(c: CollectionCatalogue, signs: BookSigns): (item: string) => CleanupPiece | undefined {
  const inBook = new Map(signs.collected.map((i) => [ownershipKey(i.name), i]))
  const books = new Map(c.books.map((b) => [b.id, b.title]))
  const chapters = new Map(c.chapters.map((x) => [x.id, books.get(x.bookId) ?? '']))
  const pages = new Map(c.pages.map((p) => [p.id, { page: p.title, book: chapters.get(p.chapterId) ?? '' }]))
  const out = new Map<string, CleanupPiece>()
  for (const i of c.items) {
    const key = ownershipKey(i.name)
    const at = pages.get(i.pageId) ?? { page: '', book: '' }
    const has = inBook.get(key)
    if (has !== undefined) out.set(key, { ...at, inBook: 'yes', ...(has.tier === undefined ? {} : { tier: has.tier }) })
    // its page was done, or the log filed one, and the export still names a copy: a spare, or the piece taken out
    else if (out.get(key) === undefined) out.set(key, { ...at, inBook: signs.pageDone.get(i.pageId) === true || signs.filed.has(key) ? 'maybe' : 'no' })
  }
  return (item) => out.get(ownershipKey(itemBaseName(item)))
}
