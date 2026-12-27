// maps/PackKinds.tsx — the Cartographer's choices, which are the map's legend too: a row a kind with its symbol as the
// map draws it, what it is, how many places, "Only" and a switch. Pointing at a row rings its marks
// on the preview.

import { useMemo, useState, type JSX, type ReactNode } from 'react'
import { Box, Button, Paper, Stack, Switch, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { MARKER_KINDS, PACK_LAYERS, PACK_LAYER_WORDS, PACK_STYLES, type MarkerKind, type PackCounts, type PackLayer } from '@shared/mapMarkers'
import { ViewToggle } from '../../components/ViewToggle'
import { FoldToggle } from '../../lib/FoldToggle'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { PackClassMenu, classNames } from './PackClassMenu'
import { PackSwatch } from './PackSwatch'
import { changePackMix, savePackKind, savePackNarrow, savePackSymbols, type PackMix } from './packChoices'
import { questScopeCounts, type PackSources } from './packMarkers'
import type { QuestScope } from './packQuests'

export interface PackKindsProps {
  choices: PackMix
  sources: PackSources | null
  /** places by kind, every zone and the zone on the preview; null while they are worked out */
  counts: PackCounts | null
  here: PackCounts | null
  onLit: (kind: MarkerKind | null) => void
}

/** Only this kind, with its class limit kept: "Only quest NPCs" after "Only for: Monk" is the monk's. */
export function onlyKind(kind: MarkerKind, { narrow }: PackMix): void {
  changePackMix({ kinds: [kind], narrow })
}

// ---- one kind ---------------------------------------------------------------------------------------------

const DESC: Readonly<Record<MarkerKind, string>> = {
  zoneline: "The game's own exit labels",
  succor: 'Pick Difficulty, Succor and Evacuate land here',
  druidPort: 'Where a druid port lands',
  wizardPort: 'Where a wizard port lands',
  itemPort: 'Where an item that ports lands',
  voidling: 'Only where a /loc is known',
  named: 'Own name and loot, or a raid target',
  other: 'Loot and a common name: orc hatchetman',
  unnamed: '"a" or "an" names: a skeleton',
  quest: 'Give a quest or take part in one',
  merchant: 'Shopkeepers',
  banker: 'Where your bank is',
  guildmaster: 'Trainers, with their class',
  guard: 'Guards, sentries, watchmen, deputies',
  townsfolk: 'No shop, quest or loot known. Some may be mobs.',
  pick: 'Mobs, NPCs and quests you add by name'
}

export interface KindRowProps extends PackKindsProps {
  kind: MarkerKind
  /** what stands under the row: its class limit */
  children?: ReactNode
}

export function KindRow({ kind, choices, counts, here, onLit, children }: KindRowProps): JSX.Element {
  const on = choices.kinds.includes(kind)
  const { name } = PACK_STYLES[kind]
  const alone = on && choices.kinds.length === 1
  const near = here?.[kind] ?? 0
  return (
    <Box data-testid={`maps-pack-kind-${kind}`} data-on={on ? 'true' : 'false'} onMouseEnter={() => onLit(kind)} onMouseLeave={() => onLit(null)} sx={{ borderRadius: 1, px: 0.75, py: 0.5, '&:hover': { bgcolor: 'action.hover' } }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: '40px minmax(0, 1fr) auto auto auto', columnGap: 1, alignItems: 'center' }}>
        <PackSwatch kind={kind} off={!on} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.25, color: on ? 'text.primary' : 'text.secondary' }}>
            {name}
          </Typography>
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary', lineHeight: 1.25 }}>
            {DESC[kind]}
          </Typography>
        </Box>
        <Box sx={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }} data-testid={`maps-pack-count-${kind}`}>
          <Typography variant="body2" sx={{ lineHeight: 1.25 }}>
            {counts === null ? '…' : counts[kind].toLocaleString()}
          </Typography>
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary', lineHeight: 1.25, whiteSpace: 'nowrap' }}>
            {near === 0 ? 'none here' : `${near.toLocaleString()} here`}
          </Typography>
        </Box>
        <Button size="small" variant="outlined" disabled={alone} aria-label={`Only ${name}`} title="Turns every other kind off; Undo brings your mix back" onClick={() => onlyKind(kind, choices)} data-testid={`maps-pack-only-${kind}`} sx={{ minWidth: 0, px: 0.75, py: 0 }}>
          Only
        </Button>
        <Switch
          size="small"
          checked={on}
          onChange={(_e, v) => savePackKind(kind, v)}
          onFocus={(e) => {
            if (e.target.matches(':focus-visible')) onLit(kind)
          }}
          onBlur={() => onLit(null)}
          slotProps={{ input: { 'aria-label': name } }}
          data-testid={`maps-pack-switch-${kind}`}
        />
      </Box>
      {children !== undefined && <Box sx={{ pl: 6, pt: 0.5, pb: 0.25, display: 'grid', gap: 0.5, justifyItems: 'start' }}>{children}</Box>}
    </Box>
  )
}

// ---- the class limits ---------------------------------------------------------------------------------------

/** "one whose page names only Monk", said for the reading picked. */
function scopeWords(scope: QuestScope, classes: readonly ClassAbbr[]): string {
  const names = classNames(classes, 'or')
  if (scope === 'only') return `NPCs of a quest whose page names only ${names}.`
  if (scope === 'shared') return `Also NPCs of quests ${names} shares with other classes.`
  return 'Also NPCs of quests open to all classes, and those whose page states no class.'
}

function QuestLimit({ choices, sources, mine }: { choices: PackMix; sources: PackSources | null; mine: readonly ClassAbbr[] }): JSX.Element {
  const { questClasses, questScope } = choices.narrow
  const some = questClasses.length > 0
  const n = useMemo(() => (some && sources !== null ? questScopeCounts(sources, questClasses) : null), [some, sources, questClasses])
  return (
    <>
      <PackClassMenu what="quest NPCs" picked={questClasses} onPick={(c) => savePackNarrow({ questClasses: c })} mine={mine} testId="maps-pack-quest-classes" />
      {some && (
        <>
          <ViewToggle
            label="Which quests"
            value={questScope}
            onChange={(v) => savePackNarrow({ questScope: v })}
            testId="maps-pack-quest-scope"
            options={[
              { value: 'only', label: 'Class only', note: n?.only.toLocaleString(), testId: 'maps-pack-scope-only' },
              { value: 'shared', label: 'Shared too', note: n?.shared.toLocaleString(), testId: 'maps-pack-scope-shared' },
              { value: 'open', label: 'Any they can do', note: n?.open.toLocaleString(), testId: 'maps-pack-scope-open' }
            ]}
          />
          <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="maps-pack-scope-words">
            {scopeWords(questScope, questClasses)}
          </Typography>
        </>
      )}
    </>
  )
}

function limitOf(kind: MarkerKind, p: PackKindsProps, mine: readonly ClassAbbr[]): ReactNode {
  if (kind === 'quest') return <QuestLimit choices={p.choices} sources={p.sources} mine={mine} />
  if (kind === 'guildmaster') return <PackClassMenu what="guildmasters" picked={p.choices.narrow.gmClasses} onPick={(c) => savePackNarrow({ gmClasses: c })} mine={mine} testId="maps-pack-gm-classes" />
  return undefined
}

// ---- the list ------------------------------------------------------------------------------------------------

function Group({ layer, fine, mine, ...p }: PackKindsProps & { layer: PackLayer; fine: boolean; mine: readonly ClassAbbr[] }): JSX.Element {
  // the picks have a panel of their own
  const kinds = MARKER_KINDS.filter((k) => k !== 'pick' && PACK_STYLES[k].layer === layer && (fine || PACK_STYLES[k].fine !== true))
  return (
    <Box role="group" aria-label={PACK_LAYER_WORDS[layer]} data-testid={`maps-pack-button-${String(layer)}`}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', mb: 0.25 }}>
        <Typography variant="subtitle2">{PACK_LAYER_WORDS[layer]}</Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          button {layer} in game
        </Typography>
      </Stack>
      {kinds.map((k) => (
        <KindRow key={k} kind={k} {...p}>
          {limitOf(k, p, mine)}
        </KindRow>
      ))}
    </Box>
  )
}

const FINE = MARKER_KINDS.filter((k) => PACK_STYLES[k].fine === true)

export function PackKinds(p: PackKindsProps): JSX.Element {
  const [fine, setFine] = useState(false)
  const mine = useCurrentClasses()
  const { kinds, symbols } = p.choices
  const on = FINE.filter((k) => kinds.includes(k)).length
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1.25 }} data-testid="maps-pack-choices">
      <Box>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          What goes on the maps
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          The number is every zone; &quot;here&quot; is the zone in the preview. An NPC of two kinds shows once.
        </Typography>
      </Box>
      {PACK_LAYERS.map((layer) => (
        <Group key={layer} layer={layer} fine={fine} mine={mine} {...p} />
      ))}
      <Box>
        <FoldToggle label={fine ? 'Fewer choices' : `More choices: item ports, other mobs, unnamed mobs, guards, townsfolk (${String(on)} on)`} open={fine} onToggle={() => setFine(!fine)} testId="maps-pack-more" />
      </Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', borderTop: 1, borderColor: 'divider', pt: 1, px: 0.75 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Draw symbols
          </Typography>
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
            Ring, star, cross, diamond and triangle on the exact spot, and names that would overlap set apart with a line
          </Typography>
        </Box>
        <Switch size="small" checked={symbols} onChange={(_e, v) => savePackSymbols(v)} slotProps={{ input: { 'aria-label': 'Draw symbols' } }} data-testid="maps-pack-symbols" data-on={symbols ? 'true' : 'false'} />
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        The Base button is always the game&apos;s own map, labels included.
      </Typography>
    </Paper>
  )
}
