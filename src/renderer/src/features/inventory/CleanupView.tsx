// inventory/CleanupView.tsx — THE INVENTORY TAB'S CLEANUP (fork #59; the owner, 2026-12-27: "The inventory tab needs to have
// a sort of cleanup mode"; requirements/inventory.md). What of the held items is safe to get rid of, what gives space back
// for nothing, and what to check first. The rules are shared/cleanup; this draws. The app never sells, moves or destroys.

import { type JSX, type ReactNode, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Snackbar, Typography } from '@mui/material'
import { ACT_LABEL } from '@shared/cleanup/reasons'
import { CLEAN_PLACES, type CleanPlace, type CleanView } from '@shared/cleanup/view'
import { exportsSummary, INVENTORY_EXPORT_OLD_MS } from '@shared/outputs/exportsSummary'
import type { NavBack } from '../../appRouting'
import { AreaTitle } from '../../components/AreaTitle'
import { FilterChip, FilterChips } from '../../components/FilterChip'
import OutputKindLine from '../../components/OutputKindLine'
import { ViewToggle } from '../../components/ViewToggle'
import { formatAge } from '../../lib/formatDate'
import { OriginBack } from '../../lib/OriginBack'
import { SearchField } from '../../lib/SearchField'
import { CleanupFound, CleanupGroups, whereWords } from './CleanupGroups'
import { ActIcon } from './CleanupRow'
import { CleanupSettings, kindLabel } from './CleanupSettings'
import { NoExport } from './NoExport'
import { useCleanupPage, type CleanupPage, type Toast } from './useCleanupPage'
import { useExportSince } from './useExportSince'

function Headline({ view, place }: { view: CleanView; place: CleanPlace }): JSX.Element {
  const { left } = view.safeHere
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 1.5 }}>
      <Typography variant="h6" component="h2" data-testid="cleanup-headline" data-safe={left}>
        <Box component="span" sx={{ color: 'primary.main' }}>
          {left}
        </Box>
        {` ${left === 1 ? 'item' : 'items'} ${whereWords(place)} ${left === 1 ? 'is' : 'are'} safe to get rid of`}
      </Typography>
      {view.slots > 0 && (
        <Typography variant="body2" data-testid="cleanup-slots" sx={{ color: 'text.secondary' }}>
          {`${String(view.slots)} more ${view.slots === 1 ? 'slot frees' : 'slots free'} up with nothing lost`}
        </Typography>
      )}
    </Box>
  )
}

/** How old the export is, what came in since, which storages it left out, and the app's own Refresh. */
function ExportLine(): JSX.Element {
  const { at, since, storages } = useExportSince()
  const closed = exportsSummary({ at, since: [], storages, now: Date.now(), age: (ms) => formatAge(ms) }).storages
  const old = at !== undefined && Date.now() - at > INVENTORY_EXPORT_OLD_MS
  const words = [
    ...(since.length === 0 ? [] : [`${String(since.length)} ${since.length === 1 ? 'item' : 'items'} looted since, not listed here`]),
    ...(old ? ['An old export, so check before you act'] : []),
    ...closed
  ]
  return (
    <Box data-testid="cleanup-export" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2 }}>
      <OutputKindLine kind="inventory" quiet onRefresh={() => void window.eq.reloadInventory()} testId="cleanup-outputfile" />
      {words.length > 0 && (
        <Typography variant="caption" title={since.slice(0, 12).join(', ')} data-testid="cleanup-since" sx={{ color: old ? 'warning.main' : 'text.secondary' }}>
          {`${words.join('. ')}.`}
        </Typography>
      )}
    </Box>
  )
}

const PLACE_LABEL: Readonly<Record<CleanPlace, string>> = { bags: 'Bags', bank: 'Bank', hoard: 'Hoard', depot: 'Depot', all: 'All' }

function Toolbar({ page, settings, onSettings }: { page: CleanupPage; settings: boolean; onSettings: () => void }): JSX.Element {
  const safeIn = page.view?.safeIn
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
      <ViewToggle
        label="Where to look"
        value={page.place}
        options={CLEAN_PLACES.map((p) => ({ value: p, label: PLACE_LABEL[p], testId: `cleanup-place-${p}`, ...(safeIn === undefined ? {} : { note: String(safeIn.get(p) ?? 0) }) }))}
        onChange={page.setPlace}
        testId="cleanup-place"
      />
      <SearchField query={page.query} onChange={page.setQuery} placeholder="Can I dump this? Type an item" ariaLabel="Can I dump this? Type an item" testid="cleanup-search" clearTestid="cleanup-search-clear" clearLabel="Clear the search" sx={{ width: 300 }} />
      <Button size="small" variant="outlined" aria-expanded={settings} onClick={onSettings} data-testid="cleanup-settings-button" sx={{ ml: 'auto' }}>
        Settings
      </Button>
    </Box>
  )
}

/** The safe rows' actions to pick one of, the Show only in force, and how many are done. */
function ActionChips({ page, view }: { page: CleanupPage; view: CleanView }): JSX.Element | null {
  const { left, done } = view.safeHere
  const { kind } = page
  if (view.acts.length < 2 && kind === null && done === 0) return null
  return (
    <FilterChips label="What to do">
      {view.acts.length > 1 && view.acts.map((a) => <FilterChip key={a.act} label={ACT_LABEL[a.act]} count={a.count} icon={<ActIcon act={a.act} />} on={view.act === a.act} onChange={(on) => page.setAct(on ? a.act : null)} testId={`cleanup-act-${a.act}`} />)}
      {kind !== null && <FilterChip label={`Only ${kindLabel(kind)}`} on removable onChange={() => page.setKind(null)} testId="cleanup-kind-on" />}
      {done > 0 && (
        <Typography variant="caption" data-testid="cleanup-progress" sx={{ color: 'text.secondary' }}>
          {`${String(done)} of ${String(left + done)} done`}
        </Typography>
      )}
    </FilterChips>
  )
}

function Answer({ page, settings, onLevels, onOpenBis }: { page: CleanupPage; settings: boolean; onLevels: () => void; onOpenBis: () => void }): JSX.Element {
  const { view, found, state } = page
  if (view === null || state.answer === null || state.gear === null) {
    return (
      <Box data-testid="cleanup-loading" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <CircularProgress size={20} />
        <Typography variant="body2">Working out what your items are for…</Typography>
      </Box>
    )
  }
  return (
    <>
      {settings && <CleanupSettings choices={page.choices} offers={state.answer.offers} gear={state.gear} kind={page.kind} onKind={page.setKind} onOpenBis={onOpenBis} />}
      {found === null && <ActionChips page={page} view={view} />}
      {found === null ? <CleanupGroups view={view} place={page.place} tools={page.tools} onLevels={onLevels} /> : <CleanupFound rows={found.rows} loading={found.loading} tools={page.tools} />}
    </>
  )
}

function ToastBar({ toast, onClose }: { toast: Toast | null; onClose: () => void }): JSX.Element {
  return (
    <Snackbar open={toast !== null} autoHideDuration={10_000} onClose={(_e, why) => (why === 'clickaway' ? undefined : onClose())} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <Alert
        severity="success"
        data-testid="cleanup-toast"
        action={
          <Button
            size="small"
            color="inherit"
            data-testid="cleanup-undo"
            onClick={() => {
              toast?.undo()
              onClose()
            }}
          >
            Undo
          </Button>
        }
      >
        {toast?.text}
      </Alert>
    </Snackbar>
  )
}

export default function CleanupView({ nav, toggle, onOpenBis }: { nav: NavBack; toggle: ReactNode; onOpenBis: () => void }): JSX.Element {
  const page = useCleanupPage()
  const [settings, setSettings] = useState(false)
  const { held, view, place } = page
  return (
    <Box data-testid="cleanup-view" sx={{ display: 'flex', flexDirection: 'column', gap: 1, height: '100%', minHeight: 0, p: 0.5 }}>
      <AreaTitle title="Inventory" caption="What you can get rid of, and why. You do it in game." start={<OriginBack nav={nav} testId="inventory-back" />}>
        <Box sx={{ ml: 'auto' }}>{toggle}</Box>
      </AreaTitle>
      {held.ready && !held.exported && <NoExport />}
      {held.exported && (
        <>
          <Box>
            {view !== null && <Headline view={view} place={place} />}
            <ExportLine />
          </Box>
          <Toolbar page={page} settings={settings} onSettings={() => setSettings(!settings)} />
          <Box data-testid="cleanup-body" data-stable-gutter sx={{ flexGrow: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5, pr: 1 }}>
            <Answer page={page} settings={settings} onLevels={() => setSettings(true)} onOpenBis={onOpenBis} />
          </Box>
        </>
      )}
      <ToastBar toast={page.toast} onClose={() => page.setToast(null)} />
    </Box>
  )
}
