// FIGHT TIPS (W5) — your own swings and casts in this segment, with short tips, on the Outgoing
// card's second tab (SegmentPanel.tsx `MeterTabs`), as Mitigation is the Incoming card's.
//
// The look is DefensePanel's: the caption header, the app's `Bar` rows in your own colour, the
// dimmed caption lines. Tips are one line each with a coloured stripe: red a fix, gold a tip, green
// good, from the theme so colour-blind mode recolours them. Every figure is `fightTips.ts`'s. The line
// is short (owner, 2026-12-22: "it's very wordy"); why and what helps is on its hover, the app's Tooltip.

import { Box, Stack, Typography } from '@mui/material'
import { Bar, KIND_COLOR, QuietNote } from './combatShared'
import { fightReport, noTipNote, wasTanking, type FightReport, type FightTip, type TipTone } from './fightTips'
import { Tooltip } from '../../lib/Tooltip'
import type { SegmentView } from '@shared/combat'

const TONE_COLOR: Record<TipTone, string> = { fix: 'error.main', tip: 'warning.main', good: 'success.main' }

function Heading({ children, right }: { children: string; right?: string }): React.JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 0.5, mt: 1 }}>
      <Typography variant="caption" noWrap sx={{ fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.secondary' }}>
        {children}
      </Typography>
      {right && (
        <Typography variant="caption" noWrap sx={{ color: 'text.secondary', minWidth: 0 }}>
          {right}
        </Typography>
      )}
    </Stack>
  )
}

function Tip({ tip }: { tip: FightTip }): React.JSX.Element {
  return (
    <Tooltip title={tip.detail}>
      <Typography
        variant="caption"
        data-testid="fight-tip"
        data-tone={tip.tone}
        sx={{ display: 'block', pl: 1, mb: 0.5, borderLeft: '3px solid', borderColor: TONE_COLOR[tip.tone] }}
      >
        {tip.text}
      </Typography>
    </Tooltip>
  )
}

function Melee({ m }: { m: NonNullable<FightReport['melee']> }): React.JSX.Element {
  const top = Math.max(...m.rows.map((r) => r.count), 1)
  const uptime = m.uptimePct === null ? '' : ` · attacking ${Math.round(m.uptimePct)}% of the fight`
  return (
    <>
      <Heading right={`${m.swings} swings · crit ${Math.round(m.critPct)}% of hits${uptime}`}>{`Your swings · hit ${Math.round(m.hitPct)}%`}</Heading>
      {m.rows.map((r) => (
        <Tooltip key={r.key} title={`${r.hint} ${r.count} of ${m.swings} swings, both hands together (the log does not name the hand).`}>
          <Box data-testid="fight-swing-row">
            <Bar
              color={KIND_COLOR.you}
              accent={r.key === 'hit' ? KIND_COLOR.you : undefined}
              pct={(r.count / top) * 100}
              name={r.label}
              right={`${r.count} · ${r.pct.toFixed(1)}%`}
            />
          </Box>
        </Tooltip>
      ))}
    </>
  )
}

function Spells({ s }: { s: NonNullable<FightReport['spells']> }): React.JSX.Element {
  const resisted = s.resistPct === null ? `${s.resists}` : `${s.resists} (${Math.round(s.resistPct)}%)`
  return (
    <>
      <Heading>Your spells</Heading>
      <Typography variant="caption" data-testid="fight-spells" sx={{ color: 'text.secondary', display: 'block' }}>
        Cast {s.casts} · fizzled {s.fizzles} · interrupted {s.interrupts} · resisted {resisted}
      </Typography>
    </>
  )
}

export function FightTipsPanel({ seg }: { seg: SegmentView }): React.JSX.Element {
  const own = seg.own
  if (!own) return <QuietNote>This view needs a newer engine: restart the app to see your swings and spells.</QuietNote>
  const r = fightReport(own, seg.ownUsual, { durationSec: seg.durationSec, tanking: wasTanking(seg.defense.swings, own.swings) })
  return (
    // Tips first: the card is a quarter of the dashboard, and the tips are what it is for. Each one
    // quotes its own numbers, so it reads before the bars it is drawn from.
    <Box data-testid="fight-tips-panel">
      <Heading right={r.usualFights > 0 ? `against your last ${r.usualFights} ${r.usualFights === 1 ? 'fight' : 'fights'}` : undefined}>Tips</Heading>
      {r.tips.length > 0 ? r.tips.map((t) => <Tip key={t.key} tip={t} />) : <QuietNote>{noTipNote(r)}</QuietNote>}
      {r.melee ? <Melee m={r.melee} /> : <QuietNote>You did not swing in this segment.</QuietNote>}
      {r.spells && <Spells s={r.spells} />}
    </Box>
  )
}
