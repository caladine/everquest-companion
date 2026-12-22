// MobWikiDrops — the wiki drop database's numbers on the mob page, NEXT TO the page's own per-kill
// figures (owner, 2026-11-29: "sure we can consume that data, just as long as we don't lose value";
// requirements/drop-db-submit.md). The player's own "seen by you · N% per kill" stays the headline;
// the wiki's figure follows it in grey and says what it is: "Wiki: 12% of 340 reported drops", a
// share of reported loot, never a chance per kill (shared/wikiDrops.ts). Main reads, caches and folds
// the figures; this file only renders them.
//
// Asked only while the player's switch is on (Preferences > Loot to the wiki; off by default). Off,
// the page says so in one line with a "Show them" link that turns the switch on: the player's click.
// Off or unreachable, main answers from the wiki's data pack instead (2026-12-22, shared/observedDrops.ts): the same
// figures as of the pack's build, dated in the caption and each row's tooltip; no request.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { Box, Divider, Typography } from '@mui/material'
import { wikiOnlyShares, wikiPackDate, type WikiDropShares, type WikiDropsReply, type WikiShare } from '@shared/wikiDrops'
import { SpellScrollsFold, useScrollSplit } from '../../lib/SpellScrollsFold'
import { Tooltip } from '../../lib/Tooltip'
import { DropRow, type OpenItem } from './MobDropRow'

/** The figures as the drop rows look them up: by counting key, with the zones they counted. */
export interface WikiView {
  shares: WikiDropShares
  byKey: Map<string, WikiShare>
  /** Set when the figures are the data pack's copy: the pack's build time (ISO). */
  asOf?: string
}

export interface WikiDropsState {
  /** null until main has answered whether the switch is on. */
  on: boolean | null
  reply: WikiDropsReply | null
  view: WikiView | null
  turnOn: () => void
}

/**
 * The switch, then (once the page's lookup has settled) one read for this mob's name and its wiki page title. Main
 * asks the wiki only while the switch is on, caching each answer for a day, so reopening the page asks nothing; off,
 * it answers from the data pack's copy.
 */
export function useWikiDrops(mob: string, page: string | undefined, zone: string | undefined, ready: boolean): WikiDropsState {
  const [on, setOn] = useState<boolean | null>(null)
  const [reply, setReply] = useState<WikiDropsReply | null>(null)
  useEffect(() => {
    let alive = true
    void window.eq
      .wikiDropsOn()
      .then((v) => {
        if (alive) setOn(v)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    setReply(null)
    if (on === null || !ready) return
    let alive = true
    void window.eq
      .wikiDropsRead(page !== undefined && page !== mob ? [mob, page] : [mob], zone)
      .then((r) => {
        if (alive) setReply(r)
      })
      .catch(() => {
        if (alive) setReply({ state: 'unavailable' })
      })
    return () => {
      alive = false
    }
  }, [mob, page, zone, on, ready])
  const turnOn = (): void => {
    void window.eq.setWikiDropsOn(true).then(setOn).catch(() => undefined)
  }
  return { on, reply, view: viewOf(reply), turnOn }
}

/** The live answer when there is one, else the data pack's copy (dated), else nothing. */
function viewOf(reply: WikiDropsReply | null): WikiView | null {
  const byKey = (s: WikiDropShares): Map<string, WikiShare> => new Map(s.items.map((x) => [x.key, x] as const))
  if (reply?.state === 'ok') return { shares: reply.shares, byKey: byKey(reply.shares) }
  if (reply?.pack !== undefined) return { shares: reply.pack.shares, byKey: byKey(reply.pack.shares), asOf: reply.pack.builtAt }
  return null
}

const quiet = { color: 'text.disabled', display: 'block', mb: 0.5 } as const

function zonesText(s: WikiDropShares): string {
  const named = s.zones.length > 0 ? ` in ${s.zones.join(', ')}` : ''
  const more = s.otherZones > 0 ? ` (+${s.otherZones} other zone${s.otherZones === 1 ? '' : 's'})` : ''
  return named + more
}

/** The data pack's total, dated: what the page shows while the live read is off or unreachable. */
function packTotal(view: WikiView): string {
  return `Wiki drop database, its copy in the data pack of ${wikiPackDate(view.asOf ?? '')}: ${view.shares.total.toLocaleString('en-US')} reported drops${zonesText(view.shares)}`
}

const PACK_TIP = "Loot every player sent to the wiki, counted per drop, as the wiki's data pack carried it (it ships with the app; no request): a share of reported loot, not a chance per kill"

/** The pack's line, when the pack has this mob. */
function PackLine({ view }: { view: WikiView | null }): JSX.Element | null {
  if (view?.asOf === undefined || view.shares.total === 0) return null
  return (
    <Tooltip title={PACK_TIP}>
      <Typography variant="caption" sx={{ ...quiet, color: 'text.secondary', mb: 0 }} data-testid="mob-wiki-drops-pack">
        {packTotal(view)}
      </Typography>
    </Tooltip>
  )
}

/** Off, with the link that turns the switch on (the pack's figures above it when it has this mob). */
function WikiDropsOff({ turnOn, view }: { turnOn: () => void; view: WikiView | null }): JSX.Element {
  const pack = view?.asOf !== undefined
  return (
    <>
      <PackLine view={view} />
      <Typography variant="caption" sx={quiet} data-testid="mob-wiki-drops-off">
        {pack ? 'Live numbers are off.' : 'Wiki drop numbers are off.'}{' '}
        <Tooltip title="Asks the wiki's drop database about each mob page you open, once a day at most">
          <Box
            component="span"
            role="button"
            tabIndex={0}
            onClick={turnOn}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') turnOn()
            }}
            sx={{ color: 'primary.main', cursor: 'pointer', textDecoration: 'underline dotted' }}
          >
            {pack ? 'Show live numbers' : 'Show them'}
          </Box>
        </Tooltip>
      </Typography>
    </>
  )
}

/** One line under the Drops heading: off with its link, asking, unreachable, nothing yet, or the total. */
export function WikiDropsCaption({ state }: { state: WikiDropsState }): JSX.Element | null {
  const { on, reply, view } = state
  if (on === null) return null
  if (!on) return <WikiDropsOff turnOn={state.turnOn} view={view} />
  if (reply === null) return <Typography variant="caption" sx={quiet}>Asking the wiki&apos;s drop database…</Typography>
  if (reply.state === 'unavailable') {
    return (
      <>
        <Typography variant="caption" sx={{ ...quiet, mb: 0 }}>The wiki&apos;s drop database could not be reached.</Typography>
        <PackLine view={view} />
      </>
    )
  }
  if (view === null || view.shares.total === 0) {
    return <Typography variant="caption" sx={quiet}>The wiki&apos;s drop database has no loot reported off this mob yet.</Typography>
  }
  return (
    <Tooltip title="Loot every player sent to the wiki, counted per drop: a share of reported loot, not a chance per kill">
      <Typography variant="caption" sx={{ ...quiet, color: 'text.secondary' }} data-testid="mob-wiki-drops-total">
        Wiki drop database: {view.shares.total.toLocaleString('en-US')} reported drops{zonesText(view.shares)}
      </Typography>
    </Tooltip>
  )
}

/** Items the wiki's database has for this mob that neither its page nor your history lists. Its spell scrolls fold
 *  into one row by the level your classes learn them, as the Drops table's do (owner Q30, 2026-12-22: "Go with your
 *  recommendations for as many as you can"). */
export function WikiOnlySection({
  view,
  listed,
  onOpenItem
}: {
  view: WikiView | null
  /** counting keys the page's table and your history already show */
  listed: ReadonlySet<string>
  onOpenItem: OpenItem
}): JSX.Element | null {
  // Main sends every item, most reported first; the ones the sections above show are skipped here.
  const unlisted = useMemo(() => (view === null ? [] : wikiOnlyShares(view.shares, listed)), [view, listed])
  const scrolls = useScrollSplit(unlisted, (s) => s.item)
  if (view === null || unlisted.length === 0) return null
  const row = (s: WikiShare): JSX.Element => <DropRow key={s.key} item={s.item} wiki={s} wikiZones={view.shares.zones} onOpenItem={onOpenItem} />
  return (
    <>
      <Divider sx={{ my: 1.5 }} />
      <Typography variant="subtitle2" gutterBottom>
        Reported to the wiki{' '}
        <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
          (not on the wiki page or in your loot)
        </Typography>
      </Typography>
      <Box sx={{ mb: 2 }} data-testid="mob-wiki-only">
        {scrolls.rest.map(row)}
        <SpellScrollsFold split={scrolls} testId="mob-wiki-only-scrolls" rowKey={(s) => s.key} renderRow={row} />
      </Box>
    </>
  )
}
