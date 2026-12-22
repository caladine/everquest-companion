// SHARE A FIGHT (plan W10): the fight card's two extra copy formats, fightShare.ts. The strings are
// the spec: one ASCII line that fits the game's 255-character chat box, and the card's own table in
// a Discord code block that fits Discord's 2000 characters.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DISCORD_MAX, fightChatLine, fightDiscordBlock } from '../src/renderer/src/features/combat/fightShare'
import { formatSegmentText, type ShownSources } from '../src/renderer/src/features/combat/copyText'
import { LINE_MAX } from '../src/shared/macros/limits'
import type { SegmentView, SourceView } from '../src/shared/combat'

function source(over: Partial<SourceView>): SourceView {
  return {
    id: 'x',
    name: 'x',
    kind: 'you',
    total: 0,
    dps: 0,
    pct: 100,
    hits: 0,
    crits: 0,
    critPct: 0,
    ambiguousHits: 0,
    ambiguousTotal: 0,
    misses: 0,
    hitPct: 100,
    missBreakdown: { miss: 0, dodge: 0, parry: 0, riposte: 0, block: 0, absorb: 0 },
    resists: 0,
    resistPct: 0,
    skills: [],
    categories: [],
    ...over
  }
}

const YOU = source({ id: 'you', name: 'You', kind: 'you', total: 8100, dps: 195 })
const PET = source({ id: 'pet', name: 'Vebarn', kind: 'pet', total: 4200, dps: 98 })

// Only the fields the level-1 outgoing copy reads.
const SEG = {
  id: 'f1',
  kind: 'fight',
  name: 'a gnoll pup',
  durationSec: 42,
  activeSec: 42,
  enemyHealTotal: 0,
  entities: [YOU, PET]
} as unknown as SegmentView

const shown = (rows: SourceView[]): ShownSources => ({
  rows,
  total: rows.reduce((n, r) => n + r.total, 0),
  dps: rows.reduce((n, r) => n + r.dps, 0),
  activeDps: rows.reduce((n, r) => n + r.dps, 0)
})

test('the chat line: the fight, then each source with its share, on one line', () => {
  assert.equal(
    fightChatLine(SEG, 'out', shown([YOU, PET])),
    'a gnoll pup (0:42): 12.3k dmg, 293 dps | You 8.1k 195 dps 66% | Vebarn (pet) 4.2k 98 dps 34%'
  )
})

test('the chat line uses the meter self label and the incoming word', () => {
  assert.match(fightChatLine(SEG, 'in', shown([YOU]), { selfLabel: 'Drammin (You)' }), /^a gnoll pup \(0:42\): 8\.1k taken, 195 dps \| Drammin \(You\) 8\.1k 195 dps 100%$/)
})

test('the chat line is plain ASCII and never longer than the game takes; the rest are counted', () => {
  const many = Array.from({ length: 30 }, (_, i) => source({ id: `a${String(i)}`, name: `Ally·${String(i)}…`, kind: 'ally', total: 1000 - i, dps: 20 }))
  const line = fightChatLine({ ...SEG, name: 'a gnoll pup · elite' } as SegmentView, 'out', shown(many))
  assert.ok(line.length <= LINE_MAX, `length ${String(line.length)}`)
  assert.match(line, /^[\x20-\x7e]+$/)
  assert.match(line, /\| \+\d+ more$/)
  assert.ok(!line.includes('\n'))
})

test('the Discord block is the card table in a code block', () => {
  const text = formatSegmentText(SEG, 'out', null, shown([YOU, PET]))
  assert.equal(fightDiscordBlock(SEG, 'out', shown([YOU, PET])), '```\n' + text + '\n```')
})

test('a Discord block past 2000 characters keeps its first lines and counts the rest', () => {
  const many = Array.from({ length: 80 }, (_, i) => source({ id: `a${String(i)}`, name: `An ally with a long name ${String(i)}`, kind: 'ally', total: 1000 - i, dps: 20 }))
  const block = fightDiscordBlock(SEG, 'out', shown(many))
  assert.ok(block.length <= DISCORD_MAX, `length ${String(block.length)}`)
  assert.ok(block.startsWith('```\n') && block.endsWith('\n```'))
  assert.match(block, /\+\d+ more lines\n```$/)
})
