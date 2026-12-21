// GemIcon - a spell's gem icon in an overlay window: the Spell set overlay's gems and the buff timer
// bars (owner, 2026-12-21, "spell icons on the buff overlay"). ONE component for both, moved here out
// of SpellSetOverlay.tsx so the bars did not get a second one.
//
// The image is `eqimg://spell/<id>`, cut from the player's own install by main's one protocol handler
// (main/spellIcons.ts, main/imageCache.ts) for every window: no copy, no cache here. An unknown id or
// a failed load draws an empty box of the same size, so a row with no icon is as tall as one with.
//
// The size is CSS px inside the overlay's zoomed content pane (overlayScale.tsx), so it grows and
// shrinks with the window's text scale like the text beside it.
//
// MUI-FREE, like every file in this bundle.

import { type JSX, useState } from 'react'

export function GemIcon({ iconId, size = 16 }: { iconId?: number; size?: number }): JSX.Element {
  const [failed, setFailed] = useState(false)
  const box: React.CSSProperties = { width: size, height: size, flexShrink: 0, alignSelf: 'center' }
  if (iconId === undefined || failed) return <span data-testid="gem-icon-empty" style={box} />
  return (
    <img
      src={`eqimg://spell/${String(iconId)}`}
      alt=""
      data-testid="gem-icon"
      onError={() => {
        setFailed(true)
      }}
      style={{ ...box, imageRendering: 'pixelated' }}
    />
  )
}
