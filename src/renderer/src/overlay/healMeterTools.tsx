// healMeterTools — the heal overlay's own "+ Procs" and "+ Clicks" (owner, 2026-12-22: asked whether
// the overlay gets its own chips, "I suppose?"). The damage meter's switch row (meterDpsTools.tsx,
// OverlaySegments.tsx), in the heal meter's green, under the title bar.
//
// THIS WINDOW'S OWN CHOICE, kept in its saved config (`OverlayConfig.healProcs`, `healClicks`): a
// window nobody pressed follows the Combat tab's chips (`overlayHealShown`), a press keeps this
// window's own from then on. UNLOCKED ONLY, as the damage meter's row: a locked meter is
// click-through below its title bar.

import type { CSSProperties, JSX } from 'react'
import type { HealShown } from '../../../shared/healProcs'
import type { OverlayChrome } from './useOverlayChrome'
import { Segment, SegmentGroup, ToolsRow, type SegmentAccent } from './OverlaySegments'

/** The heal meter's green (HealMeter's HEAL_GOLD) and its wash. */
const ACCENT: SegmentAccent = { color: '#7fd1a0', bg: 'rgba(127,209,160,0.2)' }

export function HealMeterTools({ shown, patch, noDrag }: { shown: HealShown; patch: OverlayChrome['patch']; noDrag: CSSProperties }): JSX.Element {
  return (
    <ToolsRow noDrag={noDrag} testId="overlay-heal-tools">
      <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.6)', flexShrink: 0 }}>Count in</span>
      <SegmentGroup testId="overlay-heal-origin-switch" label="Which heals count besides casts">
        <Segment
          on={shown.procs}
          testid="overlay-heal-procs"
          aria={shown.procs ? 'Proc heals counted in: press to leave them out' : 'Proc heals left out: press to count them in'}
          accent={ACCENT}
          onClick={() => patch({ healProcs: !shown.procs })}
        >
          + Procs
        </Segment>
        <Segment
          on={shown.clicks}
          testid="overlay-heal-clicks"
          aria={shown.clicks ? 'Clicky heals counted in: press to leave them out' : 'Clicky heals left out: press to count them in'}
          accent={ACCENT}
          divided
          onClick={() => patch({ healClicks: !shown.clicks })}
        >
          + Clicks
        </Segment>
      </SegmentGroup>
    </ToolsRow>
  )
}
