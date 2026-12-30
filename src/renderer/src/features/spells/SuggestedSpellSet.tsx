// spells/SuggestedSpellSet.tsx - A SUGGESTED SET TO MEMORIZE BY HAND (fork #13, P1).
//
// The owner (2026-11-29): "he wants to be able to say 'givve me the best Reincarnate buff set' or
// something and it give me the best for his level", "and also he wants it to recommend so he can
// manually pick it". On the Suggested pane, for its classes and level: pick Buffs, Permanent, Heals, Combat
// or Pet (Permanent when the classes have such a buff, Pet when they have a pet summon or a buff for one) and the best spells for the gems a set holds
// are listed, best first. A save is staged with the Saved Set Workbench's edits; nothing reaches the game
// without Send.
//
// THE SPELLS COME FIRST (owner, 2026-12-27: "Seems all messy and overwhelming"). Top to bottom: the kinds with
// the classes and level on one line; Options (SuggestedOptions.tsx), with a chip for each that is on; the
// set's name, its saves and three folds (SuggestedHead.tsx); then the list, one line a spell
// (SuggestedGemRow.tsx), with the buff totals beside it and the stacking line, the group's share and the
// left-out list under it (SuggestedBuffSide.tsx, the old Loadout tab's; owner, 2026-11-30).
//
// THE RULES IT SHOWS: the newest rung always takes the gem, and one whose older rung the log saw at a rank that
// beats it says so (owner, 2026-11-30). Undead and "Mote up higher spells" (owner, 2026-12-08) widen what
// competes; Simulate upgrade moves figures and totals only. Every gem has Swap (fork #57, SuggestedSwap.tsx),
// and Exclude (owner, 2026-12-27), and both ride the shared inputs, so Fill and the overlay hold them too.
//
// ITS INPUTS ARE FILL'S AND THE OVERLAY'S (useSpellSetSuggestInputs.ts), so the three suggest the same set.
//
// NOTHING HERE RANKS OR FILTERS (ruling 4): `suggestSpellSet` in src/shared/spellSetSuggest.ts,
// node-tested in tests/spellSetSuggest.test.mts; the save and compare rules in SuggestedSave.tsx.

import { type JSX, type ReactNode, useMemo, useState } from 'react'
import { Alert, Box, Stack, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import type { UnlockSpell } from '@shared/levelUnlocks'
import { moteDownFor } from '@shared/spellMoteDown'
import { hasPetSpells } from '@shared/spellPetSummon'
import { hasPermanentBuffs } from '@shared/spellSetBuffSide'
import { outOfSolve, type ExcludedTest } from '@shared/spellSetOverrides'
import { isBuffKind, suggestSpellSet, suggestPaneKinds, type SuggestPaneKind, type SuggestQuery, type SuggestedSet } from '@shared/spellSetSuggest'
import { ViewToggle } from '../../components/ViewToggle'
import { FoldToggle } from '../../lib/FoldToggle'
import { paintOf } from './partyPaint'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import type { AdviceAt } from './SuggestedAdvice'
import { BuffSideDetails, LeftOut, WithTotals } from './SuggestedBuffSide'
import { GemRow, GemRows } from './SuggestedGemRow'
import SuggestedHead from './SuggestedHead'
import { HideMissingWaits, OptionsOn, OptionsPanel } from './SuggestedOptions'
import { SuggestedSaveBar } from './SuggestedSave'
import { ExcludedLine, IgnoredPicks, type SwapSet } from './SuggestedSwap'
import { useLoadoutGroup } from './useLoadoutGroup'
import { useSpellSetShowRanks } from './useSpellSetShowRanks'
import { useSpellMotes } from './useSpellMotes'
import { useSpellSetSuggestInputs } from './useSpellSetSuggestInputs'

interface ListProps {
  set: SuggestedSet
  swap: SwapSet
  at: AdviceAt
  showRanks: boolean
  paint: (caster: string) => string
}

/** The suggested list for one kind; on Buffs and Pet, what stands around it. */
function SuggestedList({ set, swap, at, showRanks, paint }: ListProps): JSX.Element {
  const details = set.buffs !== undefined && (
    <BuffSideDetails
      side={set.buffs}
      paint={paint}
      rows={(g) => (
        <GemRows figures={false}>
          {g.gems.map((x, i) => (
            <GemRow key={x.name} gem={x} n={i + 1} at={at} showRanks={showRanks} paint={paint} />
          ))}
        </GemRows>
      )}
    />
  )
  if (set.gems.length === 0) {
    // With a group, what they keep up on you still shows when you cast nothing yourself.
    return (
      <Box sx={{ mt: 1 }}>
        <Alert severity="info" data-testid="spell-suggest-empty">
          {set.excluded === undefined
            ? `No ${set.label.toLowerCase()} spell for these classes at this level that the app can rank.`
            : `No other ${set.label.toLowerCase()} spell for these classes at this level. Put one back to see it here.`}
        </Alert>
        {(set.buffs?.group.length ?? 0) > 0 && details}
      </Box>
    )
  }
  return (
    <Box data-testid="spell-suggest-list" data-kind={set.kind}>
      <GemRows figures={!isBuffKind(set.kind)}>
        {set.gems.map((g, i) => (
          <GemRow key={g.pickedOver ?? g.name} gem={g} n={i + 1} at={at} showRanks={showRanks} paint={paint} swap={swap} />
        ))}
      </GemRows>
      {set.more > 0 && (
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.5 }} data-testid="spell-suggest-more">
          {`${String(set.more)} more did not fit.`}
        </Typography>
      )}
      {details}
      {set.left !== undefined && <LeftOut left={set.left} paint={paint} />}
    </Box>
  )
}

const KIND_TITLE: Partial<Record<SuggestPaneKind, string>> = {
  pet: 'Your pet summon, then the buffs that land on your pet, solved apart from yours.',
  permanent: 'The buffs that last until you die or zone (Yaulp, Shielding, the coats ...), kept out of Buffs so its gems go to timed buffs.'
}

/** Which kinds these classes have, and the picked one when it is among them. */
function useKindNow(
  picked: SuggestPaneKind | null,
  { spells, classes, level, views }: { spells: readonly UnlockSpell[]; classes: readonly ClassAbbr[]; level: number; views: SuggestQuery['views'] }
): { kind: SuggestPaneKind | null; hasPet: boolean; hasPermanent: boolean } {
  const hasPet = useMemo(() => hasPetSpells(spells, classes, level), [spells, classes, level])
  const hasPermanent = useMemo(() => hasPermanentBuffs(spells, classes, level, views), [spells, classes, level, views])
  const gone = (picked === 'pet' && !hasPet) || (picked === 'permanent' && !hasPermanent)
  return { kind: gone ? null : picked, hasPet, hasPermanent }
}

type Asked = Omit<SuggestQuery, 'kind' | 'simulate' | 'gems'>

/** The query with "Hide missing" in it. It hides only once an exported spellbook was read: the log alone has not seen every spell. */
function useHideMissing(asked: Asked, exported: boolean): Asked {
  const { hideMissing } = useSpellSetsView()
  return useMemo(() => (hideMissing && exported ? { ...asked, ownedOnly: true } : asked), [asked, hideMissing, exported])
}

/** The spells kept out of the kind's solve, for the comparison with a saved set. */
function useExcluded(query: Asked, kind: SuggestPaneKind | null): ExcludedTest | undefined {
  return useMemo(() => (kind === null ? undefined : outOfSolve(query, kind)), [query, kind])
}

interface SuggestedSpellSetProps {
  classes: readonly ClassAbbr[]
  /** the classes and level on one line, with Change */
  who: ReactNode
  /** the boxes Change opens, or nothing */
  edit: ReactNode
  /** what to say with no class known */
  none: ReactNode
}

/** The sets to pick from and, once one is picked, its name, folds and list. */
export default function SuggestedSpellSet({ classes, who, edit, none }: SuggestedSpellSetProps): JSX.Element {
  // The kind and Simulate upgrade (figures and totals only) outlive the pane and the tab
  // (owner, 2026-12-01: "when i swtch tabs i'm losing my selections"; spellSetsViewPicks.ts).
  const { kind: picked, tier, moteDown } = useSpellSetsView()
  const setKind = (next: SuggestPaneKind | null): void => setSpellSetsView({ kind: next })
  const [optionsOpen, setOptionsOpen] = useState(false)
  const ranksShown = useSpellSetShowRanks()
  const group = useLoadoutGroup()
  const paint = (caster: string): string => paintOf(group.colorOf(caster))
  // The same inputs Fill and the overlay's feed use (useSpellSetSuggestInputs.ts): level, cap, the
  // known spells, the stacking rows, the seen pairs, the Undead box and the group.
  const { data, level, cap, query: asked, exported } = useSpellSetSuggestInputs(classes, isBuffKind(picked), moteDown)
  const query = useHideMissing(asked, exported)
  const motes = useSpellMotes()
  const { kind, hasPet, hasPermanent } = useKindNow(picked, { spells: data.spells, classes, level, views: query.views })
  const set = useMemo(
    () => (kind === null || classes.length === 0 ? null : suggestSpellSet(data, classes, level, { ...query, kind, simulate: tier, moteDown })),
    [data, classes, level, kind, query, tier, moteDown]
  )
  const swap = useMemo((): SwapSet | null => {
    if (set === null) return null
    const { spells } = moteDownFor(data, classes, level, { moteDown, ranks: query.ranks }).data
    return { kind: set.kind, names: set.gems.map((g) => g.name), spells, classes, level, excluded: set.excluded }
  }, [set, data, classes, level, moteDown, query.ranks])
  const at = useMemo((): AdviceAt => ({ data, classes, level, ranks: query.ranks ?? null, exported, motes, gems: set?.gems, views: query.views }), [data, classes, level, query.ranks, query.views, exported, motes, set])
  const options = { undead: query.undead === true, group, ranks: ranksShown, exported }
  const excluded = useExcluded(query, kind)
  return (
    <Box sx={{ mb: 1.5 }} data-testid="spell-suggest">
      <SuggestedSaveBar />
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {classes.length > 0 && (
          <ViewToggle
            label="Suggested set"
            value={kind}
            options={suggestPaneKinds(hasPet, hasPermanent).map((k) => ({ value: k.kind, label: k.label, title: KIND_TITLE[k.kind], testId: `spell-suggest-${k.kind}` }))}
            onChange={setKind}
            onNone={() => setKind(null)}
          />
        )}
        {who}
        {set !== null && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', ml: 'auto' }}>
            <OptionsOn kind={set.kind} {...options} />
            <FoldToggle strong label="Options" open={optionsOpen} onToggle={() => setOptionsOpen(!optionsOpen)} testId="spell-suggest-options" />
          </Stack>
        )}
      </Stack>
      {edit}
      <HideMissingWaits exported={exported} />
      {optionsOpen && set !== null && <OptionsPanel kind={set.kind} {...options} />}
      {classes.length === 0 && <Box sx={{ mt: 1 }}>{none}</Box>}
      {classes.length > 0 && set === null && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }} data-testid="spell-suggest-pick-one">
          Pick a set above to see the best spells to memorize for these classes at this level.
        </Typography>
      )}
      {set !== null && swap !== null && (
        <>
          <SuggestedHead set={set} at={at} cap={cap} showRanks={ranksShown[0]} excluded={excluded} />
          <ExcludedLine set={set} />
          <IgnoredPicks kind={set.kind} ignored={set.ignored ?? []} />
          <WithTotals set={set} tier={tier} grouped={(set.buffs?.group.length ?? 0) > 0}>
            <SuggestedList set={set} swap={swap} at={at} showRanks={ranksShown[0]} paint={paint} />
          </WithTotals>
        </>
      )}
    </Box>
  )
}
