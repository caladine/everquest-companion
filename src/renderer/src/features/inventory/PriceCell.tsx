// inventory/PriceCell.tsx — THE INVENTORY TAB'S PRICE CELL (owner, 2026-12-17; shared/itemPrice.ts has the rule):
// what one is worth and one small word for where that came from (yours, sold, vendor, wiki), every price found and
// the stack's worth on hover. A click types his own price in place: Enter or leaving the field keeps it, Escape
// leaves it as it was, an empty field takes it off. It is kept in the Auction House watchlist, so the Auction House
// tab's watch panel shows the same price.

import { type JSX, type KeyboardEvent, useRef, useState } from 'react'
import { Box, InputBase, TableCell } from '@mui/material'
import EditOutlined from '@mui/icons-material/EditOutlined'
import { formatPlatExact, platFieldCommit } from '@shared/bazaar'
import { PRICE_SOURCE_WORD, priceText, priceTitle } from '@shared/itemPrice'
import { SOCKET_LANE, type JudgedItem } from './heldItems'

/** px the cell draws beside its words: the pencil and its gap. */
export const PRICE_EXTRA = 18

/** The source word's size, smaller than the number's. */
export const PRICE_WORD_PX = 11

function PriceInput({ start, onDone }: { start: string; onDone: (text: string | null) => void }): JSX.Element {
  const [text, setText] = useState(start)
  // Once: the blur that follows Enter or Escape (the field leaving the page) must not answer again.
  const ended = useRef(false)
  const end = (v: string | null): void => {
    if (ended.current) return
    ended.current = true
    onDone(v)
  }
  const key = (e: KeyboardEvent): void => {
    if (e.key === 'Enter') end(text)
    else if (e.key === 'Escape') end(null)
  }
  return (
    <InputBase
      autoFocus
      value={text}
      placeholder="e.g. 2.5k"
      onChange={(e) => setText(e.target.value)}
      onKeyDown={key}
      onBlur={() => end(text)}
      onClick={(e) => e.stopPropagation()}
      inputProps={{ 'aria-label': 'Your price for one', 'data-testid': 'inventory-price-input' }}
      sx={{ fontSize: 13, width: '100%', borderBottom: 1, borderColor: 'primary.main', '& input': { p: 0, textAlign: 'right' } }}
    />
  )
}

export function PriceCell({ it, onSet }: { it: JudgedItem; onSet: (name: string, price: number | null) => void }): JSX.Element {
  const [editing, setEditing] = useState(false)
  if (it.lane === SOCKET_LANE) return <TableCell />
  const p = it.price ?? null
  const typed = p?.facts.typed ?? null
  const done = (text: string | null): void => {
    setEditing(false)
    if (text === null) return
    // Text that is not a price changes nothing; an empty field takes his price off.
    const next = platFieldCommit(text)
    if (next !== undefined && next !== typed) onSet(it.item, next)
  }
  return (
    <TableCell
      align="right"
      data-testid="inventory-price"
      data-source={p?.source ?? ''}
      title={editing ? undefined : priceTitle(p, it.count)}
      onClick={(e) => {
        e.stopPropagation()
        setEditing(true)
      }}
      sx={{ fontSize: 13, cursor: 'text', '&:hover .price-edit': { opacity: 0.7 } }}
    >
      {editing ? (
        <PriceInput start={typed === null ? '' : formatPlatExact(typed)} onDone={done} />
      ) : (
        <>
          {p !== null && (
            <>
              {priceText(p)}
              <Box component="span" data-testid="inventory-price-source" sx={{ ml: 0.5, fontSize: PRICE_WORD_PX, color: p.source === 'yours' ? 'primary.main' : 'text.secondary' }}>
                {PRICE_SOURCE_WORD[p.source]}
              </Box>
            </>
          )}
          <EditOutlined className="price-edit" sx={{ fontSize: 14, ml: 0.5, verticalAlign: 'middle', opacity: 0, color: 'text.secondary' }} />
        </>
      )}
    </TableCell>
  )
}
