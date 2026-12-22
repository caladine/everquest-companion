// SHARE A FIGHT: the two extra copy formats on the Combat tab's fight card (plan W10, queue item 6,
// owner 2026-12-22: "Queue it all and do it all"), beside the card's plain-text copy (copyText.ts).
//
//   chatLine    one line for the game's chat box: the game takes 255 characters (macros/limits.ts
//               LINE_MAX, measured), and types plain ASCII only, so no '·' and no '…'. Sources are
//               added in the panel's order while they fit; the rest are counted, never clipped
//               mid-number.
//   discordBlock the card's own plain-text table (formatSegmentText, unchanged) inside a markdown
//               code block, so Discord draws it monospaced and the columns stay lined up. A
//               Discord message holds 2000 characters; a longer table loses its last lines and
//               says how many.
//
// Pure, MUI-free, node-tested (tests/combatFightShare.test.mts), like copyText.ts.

import type { SegmentView } from '@shared/combat'
import { LINE_MAX } from '../../../../shared/macros/limits'
import { formatNum, formatRate } from '../../lib/formatRate'
import { fmtDur } from './copyTable'
import { formatSegmentText, sourceName, type ShownSources } from './copyText'
import type { CopyFormat } from './CopyButton'

/** Discord's message limit, in characters. */
export const DISCORD_MAX = 2000

/** The meter's self label (`Drammin (You)` when that pref is on), and the length cap (the format's own by default). */
export interface ShareOptions {
  selfLabel?: string | null
  max?: number
}

/** The two formats as the fight card's copy menu offers them (CopyButton `more`). */
export function fightCopyFormats(seg: SegmentView, mode: 'out' | 'in', shown: ShownSources, selfLabel: string | null): CopyFormat[] {
  return [
    { label: 'One line for game chat', getText: () => fightChatLine(seg, mode, shown, { selfLabel }), testId: 'copy-fight-chat' },
    { label: 'Table for Discord', getText: () => fightDiscordBlock(seg, mode, shown, { selfLabel }), testId: 'copy-fight-discord' }
  ]
}

/** The game's chat box types printable ASCII only: anything else goes, and runs of spaces close up. */
function ascii(s: string): string {
  return s
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** `Gnoll Pup (0:42): 12.3k dmg, 293 dps`, the fight's head; `taken` for the incoming side. */
function chatHead(seg: SegmentView, mode: 'out' | 'in', shown: ShownSources): string {
  const what = mode === 'out' ? 'dmg' : 'taken'
  return `${ascii(seg.name)} (${fmtDur(seg.durationSec)}): ${formatNum(shown.total)} ${what}, ${formatRate(shown.dps)}`
}

/**
 * The fight as ONE line for game chat, at most `max` (the game's 255) characters: the head, then
 * each source as `Name 8.1k 195 dps 66%` in the panel's order while it fits, then `+N more`.
 */
export function fightChatLine(
  seg: SegmentView,
  mode: 'out' | 'in',
  shown: ShownSources,
  { selfLabel = null, max = LINE_MAX }: ShareOptions = {}
): string {
  let line = chatHead(seg, mode, shown)
  if (line.length > max) return line.slice(0, max)
  const rows = shown.rows
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const share = shown.total > 0 ? ` ${String(Math.round((r.total / shown.total) * 100))}%` : ''
    const part = ` | ${ascii(sourceName(r, selfLabel))} ${formatNum(r.total)} ${formatRate(r.dps)}${share}`
    const left = rows.length - i - 1
    const tail = left > 0 ? ` | +${String(left)} more` : ''
    // Room for this one and, when more follow, for the count of the rest after it.
    if ((line + part + tail).length > max) {
      const rest = rows.length - i
      const more = ` | +${String(rest)} more`
      return (line + more).length <= max ? line + more : line
    }
    line += part
  }
  return line
}

/**
 * The card's plain-text table in a Discord code block. Within `max` (Discord's 2000) characters:
 * a longer table keeps its first lines and ends with `+N more lines`.
 */
export function fightDiscordBlock(
  seg: SegmentView,
  mode: 'out' | 'in',
  shown: ShownSources,
  { selfLabel = null, max = DISCORD_MAX }: ShareOptions = {}
): string {
  const open = '```\n'
  const close = '\n```'
  const lines = formatSegmentText(seg, mode, selfLabel, shown).split('\n')
  const fits = (body: string[]): boolean => open.length + body.join('\n').length + close.length <= max
  if (fits(lines)) return open + lines.join('\n') + close
  const kept = [...lines]
  for (;;) {
    kept.pop()
    const note = `+${String(lines.length - kept.length)} more lines`
    if (kept.length === 0 || fits([...kept, note])) return open + [...kept, note].join('\n') + close
  }
}
