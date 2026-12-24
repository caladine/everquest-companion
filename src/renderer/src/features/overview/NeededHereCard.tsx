// NeededHereCard — "Needed here", the Overview card for the zone you stand in (plan 2026-12-22-competitor-features.md
// W8, queue item 5; owner, 2026-12-22: "Queue it all and do it all"). One short list grouped by source: your quest
// plan's steps here, the drops here your plans still need (quest, epic, Sky, wish list), your picked Slayer counters
// with mobs here, and the unlocks an NPC here hands out. It switches by itself as the log shows you zone; the data
// is useNeededHere.ts's, the join shared/zoneNeeds.ts's.
//
// EASY BY DEFAULT (RULES.md rule 22): each group shows its first rows and a "+N more" for the rest; each row opens
// its tab (a quest step its quest, a drop its item, Slayer the Achievements tab, an unlock its row on Unlocks); a
// zone with nothing is one quiet line. The card is its own chunk (overviewWidgets.tsx loads it lazily).

import { useState, type JSX, type ReactNode } from 'react'
import { Box, Link, Stack, Typography } from '@mui/material'
import { UNLOCK_KIND_WORD, zoneNeedDropGroups, zoneNeedsCount, zoneNeedsEmpty, type HereDrop, type HereSlayer, type HereStep, type HereUnlock } from '@shared/zoneNeeds'
import { CellLink } from '../../lib/CellLink'
import { ItemIcon, ITEM_ICON_DENSE_PX } from '../../lib/ItemIcon'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { useQuestPageLink } from '../../lib/questPageLink'
import { useUnlockLink } from '../../lib/unlockLink'
import { DashCard, QuietNote } from '../combat/combatShared'
import { SkyNeedSource } from '../posky/SkyNeedSource'
import { useNeededHere } from './useNeededHere'

/** Rows a group shows before "+N more". */
const FIRST = 4
/** Mobs named on a row before "+N". */
const MOBS_SHOWN = 2

const dim = { color: 'text.secondary' } as const

/** "a fire beetle, a scarab +3". */
function mobsText(mobs: readonly string[]): string {
  const rest = mobs.length > MOBS_SHOWN ? ` +${String(mobs.length - MOBS_SHOWN)}` : ''
  return `${mobs.slice(0, MOBS_SHOWN).join(', ')}${rest}`
}

/** A source's heading and its rows, the first few shown. */
function Group<T>({ title, rows, testId, children }: { title: string; rows: readonly T[]; testId: string; children: (row: T) => ReactNode }): JSX.Element | null {
  const [all, setAll] = useState(false)
  if (rows.length === 0) return null
  const shown = all ? rows : rows.slice(0, FIRST)
  return (
    <Box data-testid={testId} sx={{ mb: 0.75 }}>
      <Typography variant="caption" component="div" sx={{ ...dim, fontWeight: 600 }}>
        {`${title} (${String(rows.length)})`}
      </Typography>
      {shown.map(children)}
      {rows.length > FIRST && (
        <Link component="button" type="button" variant="caption" data-testid="needed-here-more" onClick={() => { setAll(!all) }}>
          {all ? 'fewer' : `+${String(rows.length - FIRST)} more`}
        </Link>
      )}
    </Box>
  )
}

/** A row: its main line, a word on the right, and a quiet second line. */
function Row({ main, right, sub, subTitle, testId }: { main: ReactNode; right?: ReactNode; sub?: ReactNode; subTitle?: string; testId: string }): JSX.Element {
  return (
    <Box data-testid={testId} sx={{ py: 0.25 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', minWidth: 0 }}>
        <Box sx={{ minWidth: 0, flexGrow: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', typography: 'body2' }}>{main}</Box>
        {right !== undefined && (
          <Typography variant="caption" sx={{ ...dim, flexShrink: 0, whiteSpace: 'nowrap' }}>
            {right}
          </Typography>
        )}
      </Stack>
      {sub !== undefined && sub !== '' && (
        <Typography variant="caption" component="div" title={subTitle ?? (typeof sub === 'string' ? sub : undefined)} sx={{ ...dim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {sub}
        </Typography>
      )}
    </Box>
  )
}

function StepRow({ s }: { s: HereStep }): JSX.Element {
  const open = useQuestPageLink()
  return (
    <Row
      testId="needed-here-step"
      main={<span title={s.verb}>{s.verb}</span>}
      right={s.ready ? <Box component="span" sx={{ color: 'success.main' }}>ready</Box> : undefined}
      sub={open === null || s.quest === '' ? s.quest : <CellLink text={s.quest} onOpen={() => { open(s.quest) }} />}
      subTitle={s.quest}
    />
  )
}

function DropRow({ d, onOpenLoot }: { d: HereDrop; onOpenLoot: (item: string) => void }): JSX.Element {
  const count = d.have !== undefined && d.need !== undefined ? `${String(d.have)} of ${String(d.need)}` : undefined
  const forWhat = d.for === undefined ? '' : `for ${d.for}${d.more !== undefined && d.more > 0 ? ` +${String(d.more)}` : ''} · `
  return (
    <Row
      testId="needed-here-drop"
      main={
        <>
          <ItemIcon name={d.item} size={ITEM_ICON_DENSE_PX} inline sx={{ mr: 0.5 }} />
          <KnownItemTooltip name={d.item} clickThrough>
            <Box component="span">
              <CellLink text={d.item} onOpen={() => { onOpenLoot(d.item) }} />
            </Box>
          </KnownItemTooltip>
        </>
      }
      right={count}
      sub={`${forWhat}from ${mobsText(d.mobs)}`}
    />
  )
}

function SlayerRow({ s, onOpen }: { s: HereSlayer; onOpen: () => void }): JSX.Element {
  return (
    <Row
      testId="needed-here-slayer"
      main={<CellLink text={s.achievement} onOpen={onOpen} />}
      right={`${s.left.toLocaleString()} left`}
      sub={`${s.label} · ${mobsText(s.mobs)}`}
    />
  )
}

function UnlockRow({ u }: { u: HereUnlock }): JSX.Element {
  const open = useUnlockLink()
  const name = `${u.name} (${UNLOCK_KIND_WORD[u.kind]})`
  return (
    <Row
      testId="needed-here-unlock"
      main={open === null ? name : <CellLink text={name} onOpen={() => { open({ kind: u.kind, name: u.name }) }} />}
      sub={`${u.lines.join(', ')} · from ${mobsText(u.givers)}`}
    />
  )
}

export default function NeededHereCard({ onOpenLoot, onOpenSlayer }: { onOpenLoot: (item: string) => void; onOpenSlayer: () => void }): JSX.Element {
  const { zone, needs, ready, sky, onSky } = useNeededHere()
  const right = zone === undefined ? undefined : (
    <Typography variant="caption" noWrap data-testid="needed-here-zone" sx={{ ...dim, minWidth: 0 }}>
      {zone}
    </Typography>
  )
  let body: ReactNode
  if (zone !== undefined && !ready) body = <QuietNote>Reading what your plans need here&hellip;</QuietNote>
  else if (zoneNeedsCount(needs) === 0) body = <QuietNote>{zoneNeedsEmpty(zone)}</QuietNote>
  else {
    body = (
      <>
        <Group title="Quest steps" rows={needs.steps} testId="needed-here-steps">{(s) => <StepRow key={s.key} s={s} />}</Group>
        {zoneNeedDropGroups(needs.drops).map((g) => (
          <Group key={g.why} title={g.title} rows={g.rows} testId={`needed-here-drops-${g.why}`}>
            {(d) => <DropRow key={d.item} d={d} onOpenLoot={onOpenLoot} />}
          </Group>
        ))}
        <Group title="Slayer" rows={needs.slayer} testId="needed-here-slayers">{(s) => <SlayerRow key={s.id} s={s} onOpen={onOpenSlayer} />}</Group>
        <Group title="Unlocks" rows={needs.unlocks} testId="needed-here-unlocks">{(u) => <UnlockRow key={`${u.kind}:${u.name}`} u={u} />}</Group>
      </>
    )
  }
  return (
    <DashCard title="Needed here" testId="overview-needed-here" right={right}>
      {sky && <SkyNeedSource onIndex={onSky} />}
      <Box data-testid="needed-here-body" data-zone={zone ?? ''}>{body}</Box>
    </DashCard>
  )
}
