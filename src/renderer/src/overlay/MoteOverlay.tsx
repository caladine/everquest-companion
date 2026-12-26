// MoteOverlay — the mote calculator over the game (Malkil, relayed by the owner, 2026-12-16: "Should probably be a
// optional overlay also ... a screenshot tool they can click on the calculator overlay where if the item is up it
// automatically lists all items it sees"). The next step in large type and up to three after it, as approved on the
// mockup. It is the Loot tab's Motes section in small: the same choices, sums and words (features/loot/motes/
// moteStore.ts, shared/moteCalc.ts), so a change in either shows in both. The counts and points come from the main
// window (MoteFeedPublisher.tsx).
//
// PINNED it is the answer alone: the item, the bar and the steps. Unpinned it has the target's controls and Read screen.
//
// BOTH (issue #56): with Both picked in the Motes section the steps are done with motes and fragments together
// (shared/moteMix.ts), and every count says which it is.
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle. No tooltips (JOS-358).

import type { JSX } from 'react'
import { moteSteps, planHeld, stepKey, VOID_WORTH_FROM, type CalcStep, type MoteTable, type StepHeld } from '@shared/moteCalc'
import { bothHeld, heldCounts, moteQuery, type MoteCalcState, type MoteFeed } from '@shared/moteCalcState'
import { beyondNote, halfNote, heldNotes, mixEndText, mixGet, mixRowTakes, mixShort, mixSpill, mixTakes, plural, stepName, stepTakes } from '@shared/moteCalcText'
import { mixPlan, type MixRow, type MixStep } from '@shared/moteMix'
import { goodBadVar } from '../../../shared/goodBad'
import { OVERLAY_FONT } from '../../../shared/overlayFont'
import { useMoteCalc, useMoteFeed } from '../features/loot/motes/moteStore'
import { useMoteScreen } from '../features/loot/motes/useMoteScreen'
import { BgFooter } from './BgFooter'
import { MoteControls, MoteFound, TextButton } from './moteOverlayParts'
import { OverlayHeader } from './OverlayHeader'
import { OverlayContent } from './overlayScale'
import { useOverlayChrome } from './useOverlayChrome'

const ACCENT = '#d9b25f'
const ACCENT_BG = 'rgba(217,178,95,0.2)'
const ITEM = '#5fe08a'
const DIM = 'rgba(255,255,255,0.6)'
const GOOD = goodBadVar('good', '#7fd18b')
const BAD = goodBadVar('bad', '#ff8079')
/** Steps listed under the next one. */
const AFTER = 3

/** What a step no mote does says under the big line. */
function plainLine(step: Exclude<CalcStep, { kind: 'mote' }>, s: MoteCalcState): string {
  if (step.kind === 'beyond') return beyondNote(s.cur === step.from ? s.x : 0)
  return step.half === true ? halfNote(s.kind, step.kind === 'void' ? step.by : null) : ''
}

/** The line under the big one: its points, and the other family's count for the same step. */
function costLine(step: CalcStep, s: MoteCalcState, table: MoteTable): string {
  if (step.kind !== 'mote') return plainLine(step, s)
  const other = s.fam === 'm' ? 'f' : 'm'
  const same = moteSteps(table, moteQuery(s, other))[0]
  const or = same.kind === 'mote' ? `. Or ${stepTakes(same, other)}` : ''
  // A void mote is said only where one is worth spending (owner: "almost never below +7").
  const orVoid = step.from >= VOID_WORTH_FROM ? `${or === '' ? '. Or' : ', or'} 1 void mote` : ''
  return `${plural(step.need - step.covered, 'point')}, ${String(step.each)} each${or}${orVoid}`
}

/** Whether the player's own cover the step; nothing is said when no count is known. */
function HeldLine({ step, held, blank }: { step: CalcStep; held: StepHeld; blank: boolean }): JSX.Element | null {
  if (step.kind !== 'mote') return null
  if (blank) return <div style={{ fontSize: 11, color: DIM }}>{UNREAD}</div>
  return (
    <>
      <div data-testid="mote-overlay-held" style={{ fontSize: 12.5, color: held.short > 0 ? BAD : GOOD }}>
        {held.short > 0 ? `You are short ${held.short.toLocaleString('en-US')}` : 'You hold enough'}
      </div>
      {heldNotes(step, held).map((n) => (
        <div key={n} style={{ fontSize: 11, color: DIM }}>
          {n}
        </div>
      ))}
    </>
  )
}

/** The step's own lines: its name with the bar, the answer large, and what it costs. */
function NextStep({ s, name, takes, cost }: { s: MoteCalcState; name: string; takes: string; cost: string }): JSX.Element {
  return (
    <>
      <div style={{ fontSize: 12.5, fontWeight: 600 }}>
        {name}
        {s.x > 0 && <span style={{ fontWeight: 400, color: DIM }}>{`  ${s.x.toLocaleString('en-US')} / ${(2 ** s.cur).toLocaleString('en-US')}`}</span>}
      </div>
      <div data-testid="mote-overlay-next" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2, color: ACCENT }}>
        {takes}
      </div>
      <div style={{ fontSize: 11.5, color: DIM }}>{cost}</div>
    </>
  )
}

/** Up to three steps after the next, a line each. */
function AfterSteps({ rows }: { rows: { key: string; name: string; takes: string }[] }): JSX.Element | null {
  if (rows.length === 0) return null
  return (
    <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', marginTop: 6, paddingTop: 4 }}>
      {rows.slice(0, AFTER).map((r) => (
        <div key={r.key} data-testid="mote-overlay-after" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, padding: '1px 0', fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ whiteSpace: 'nowrap' }}>{r.name}</span>
          <span style={{ textAlign: 'right' }}>{r.takes}</span>
        </div>
      ))}
    </div>
  )
}

const UNREAD = 'Your counts are not read yet: open your Currencies window and press Read screen.'

/** With both families: whether the player's own cover the step, and what is still to get beside them. */
function MixHeldLine({ step, blank }: { step: MixStep; blank: boolean }): JSX.Element {
  if (blank) return <div style={{ fontSize: 11, color: DIM }}>{UNREAD}</div>
  return (
    <>
      <div data-testid="mote-overlay-held" style={{ fontSize: 12.5, color: step.short > 0 ? BAD : GOOD }}>
        {step.short > 0 ? `You are ${mixShort(step)}` : 'You hold enough'}
      </div>
      {[step.short > 0 && step.use.length > 0 ? mixGet(step) : '', mixSpill(step)].filter((t) => t !== '').map((t) => (
        <div key={t} style={{ fontSize: 11, color: DIM }}>
          {t}
        </div>
      ))}
    </>
  )
}

/** The line under a step done with both: its points, and a void mote where one is worth spending. */
function mixCost(step: MixRow, s: MoteCalcState): string {
  if (step.kind !== 'mix') return plainLine(step, s)
  return `${plural(step.need - step.covered, 'point')}, motes and fragments${step.from >= VOID_WORTH_FROM ? '. Or 1 void mote' : ''}`
}

/** The steps with Both picked. */
function MixSteps({ s, feed, table }: { s: MoteCalcState; feed: MoteFeed; table: MoteTable }): JSX.Element {
  const held = bothHeld(s, feed)
  const plan = mixPlan(table, moteQuery(s), { m: held.m.counts, f: held.f.counts }, s.goal)
  const [next, ...rest] = plan.rows
  const key = (r: MixRow): string => `${String(r.from)}${'half' in r && r.half === true ? '-half' : ''}`
  return (
    <div data-testid="mote-overlay-mix">
      <NextStep s={s} name={stepName(next)} takes={next.kind === 'mix' ? mixTakes({ ...next, short: next.use.length > 0 ? 0 : next.short }) : mixRowTakes(next)} cost={mixCost(next, s)} />
      {next.kind === 'mix' && <MixHeldLine step={next} blank={held.blank} />}
      <AfterSteps rows={rest.map((r) => ({ key: key(r), name: stepName(r), takes: mixRowTakes(r) }))} />
      {!held.blank && plan.short === 0 && plan.end !== null && (
        <div data-testid="mote-overlay-end" style={{ fontSize: 11.5, color: GOOD, marginTop: 4 }}>
          {mixEndText(plan.end, s.kind === 'item')}
        </div>
      )}
    </div>
  )
}

function Steps({ s, feed, table }: { s: MoteCalcState; feed: MoteFeed; table: MoteTable }): JSX.Element {
  const q = moteQuery(s)
  const rows = moteSteps(table, q)
  const held = heldCounts(s, feed)
  const plan = planHeld(table, q, rows, { counts: held.counts, condense: s.condense })
  const [next, ...rest] = rows
  return (
    <div>
      <NextStep s={s} name={stepName(next)} takes={stepTakes(next, s.fam)} cost={costLine(next, s, table)} />
      <HeldLine step={next} held={plan[0]} blank={held.blank} />
      <AfterSteps rows={rest.map((r) => ({ key: stepKey(r), name: stepName(r), takes: stepTakes(r, s.fam) }))} />
    </div>
  )
}

/** The item's name and the steps, the window's whole content while pinned. */
function Answer({ s, feed }: { s: MoteCalcState; feed: MoteFeed }): JSX.Element {
  if (feed.table === null) return <div style={{ fontSize: 11, color: DIM, padding: '8px 2px' }}>Waiting for the item data.</div>
  return (
    <>
      {s.kind === 'item' && s.name !== '' && (
        <div data-testid="mote-overlay-item" style={{ fontSize: 12.5, fontWeight: 600, color: ITEM }}>
          {s.name}
        </div>
      )}
      {s.mix ? <MixSteps s={s} feed={feed} table={feed.table} /> : <Steps s={s} feed={feed} table={feed.table} />}
    </>
  )
}

export default function MoteOverlay(): JSX.Element {
  const s = useMoteCalc()
  const feed = useMoteFeed()
  const screen = useMoteScreen(window.eqOverlay.moteReadScreen)
  const { locked, bgAlpha, textScale, hovering, patch, toggleLock, capture, dragRegion, noDrag } = useOverlayChrome()
  const found = locked ? null : screen.found

  return (
    <div
      data-testid="mote-overlay"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: OVERLAY_FONT,
        color: '#f2f2f2',
        background: `rgba(14,17,21,${bgAlpha})`,
        border: locked ? '1px solid rgba(255,255,255,0.04)' : `1px solid ${ACCENT}66`,
        borderRadius: 8,
        boxSizing: 'border-box',
        overflow: 'hidden'
      }}
    >
      <OverlayHeader tag="MOTES" title="Mote calculator" titleColor={ACCENT} iconAccentBg={ACCENT_BG} chrome={{ locked, hovering, dragRegion, noDrag, toggleLock, capture }} />
      <OverlayContent textScale={textScale} testId="mote-overlay-body" locked={locked} capture={capture}>
        {!locked && (
          <TextButton wide on onClick={screen.read} testId="mote-overlay-read" disabled={screen.busy}>
            {screen.busy ? 'Reading the game window…' : '📷 Read screen'}
          </TextButton>
        )}
        {found === null ? (
          <>
            {!locked && <MoteControls s={s} />}
            <Answer s={s} feed={feed} />
          </>
        ) : (
          <MoteFound found={found} screen={screen} />
        )}
      </OverlayContent>
      {!locked && <BgFooter accent={ACCENT} bgAlpha={bgAlpha} textScale={textScale} patch={patch} noDrag={noDrag} />}
    </div>
  )
}
