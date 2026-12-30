// spells/SuggestedSave.tsx - SAVE THE SUGGESTION, AND ITS DIFFERENCE FROM A SAVED SET (fork #13).
//
// Owner, 2026-12-01: "Suggested sets to be able to be "Saved to" a set (either overwriting or a new
// set)", and "under Suggested, include the DIFF from option C" (the clickable mockup). So beside the
// suggested gems: "Save as new set" (one click, the name prefilled `SH:Buff`, editable), "Overwrite"
// (the sets closest first), and, behind the first fold over the list, the closest saved set against the
// suggestion as the changes to make
// (owner, 2026-12-01: "perhaps highlight the spell that's being recommended to change"): one row a
// change, "your spell -> suggested spell" with the incoming spell highlighted, then "add X" or
// "drop Y", the spells both hold on one collapsed dimmed line, with one-click Overwrite. This is the
// one compare
// on the pane (the side by side "Compare a saved set" of 2026-11-30 folded in): its picker still
// remembers the choice (spellSetsViewPicks.ts) and offers every character file's sets, defaulting to
// the closest set of the file saved into.
//
// Saves go to the Saved Set Workbench's file and are staged there (spellSetStageStore.ts), with the
// same unsent bar; nothing reaches the game without Send. The ranking is src/shared/spellSetStage.ts
// `compareChoices` / `closestSets`, the matching `pairSavedWithSuggested`, the rows `swapsFromPairs`
// (spellSetSwaps.ts); all node-tested.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, Link, Menu, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import type { LevelUnlockData, UnlockSpell } from '@shared/levelUnlocks'
import { foldName } from '@shared/spellKey'
import { NEWER_SPELL, swapGainWords } from '@shared/spellSwapGain'
import { addSet, fillSet, renameSet, SPELL_SET_NAME_MAX, suggestedIds, suggestedSetName } from '@shared/spellSetsEdit'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { compareChoices, olderRungs, overwriteChoices, type CompareChoice } from '@shared/spellSetStage'
import { pairSavedWithSuggested, savedSetChoices } from '@shared/spellSetPairing'
import type { SuggestedGem, SuggestedSet } from '@shared/spellSetSuggest'
import { changesLabel, sameLine, swapsFromPairs, type SpellSwap, type SpellSwapList } from '@shared/spellSetSwaps'
import { useModule } from '../../lib/useModule'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import InfoTip from '../../lib/InfoTip'
import { SpellTooltip } from '../../lib/SpellCard'
import SpellIcon from './SpellIcon'
import SpellSetSendBar from './SpellSetSendBar'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import { markSavedAs, pickStaged, useStageState } from './spellSetStageStore'
import { UnseenChip } from './UnseenChip'
import { useSpellIconOf } from './useSpellIconOf'
import { useSpellIdsFor } from './useSpellIdsFor'
import { type SpellSetEditor, useSpellSetEditor } from './useSpellSetEditor'
import { useWorkbenchFile } from './useWorkbenchFile'

/** What a save and the changes are worked out from. */
export interface SaveQuestion {
  set: SuggestedSet
  data: LevelUnlockData
  classes: readonly ClassAbbr[]
  level: number
  cap: number
}

/** The unsent bar for the file the pane saves into, once something is staged. */
export function SuggestedSaveBar(): JSX.Element | null {
  const { reply, file } = useWorkbenchFile()
  if (reply === null || file === undefined) return null
  return <BarFor file={file} names={reply.names} />
}

function BarFor({ file, names }: { file: SpellSetFile; names: Readonly<Record<string, string>> }): JSX.Element | null {
  const editor = useSpellSetEditor(file, names)
  return <SpellSetSendBar editor={editor} hideWhenClean />
}

/** The suggestion's names as the file's ids (`exact` lookup), learned for the names shown. */
function useSuggestedIds(set: SuggestedSet, classes: readonly ClassAbbr[], editor: SpellSetEditor) {
  const names = useMemo(() => set.gems.map((g) => g.name), [set.gems])
  const idOf = useSpellIdsFor(names, classes)
  const ready = names.every((n) => idOf(n) !== undefined) && names.some((n) => typeof idOf(n) === 'number')
  const take = (): { ids: number[]; missing: string[] } => {
    const known: Record<string, number> = {}
    const learned: Record<string, string> = {}
    for (const n of names) {
      const id = idOf(n)
      if (typeof id === 'number') {
        known[n] = id
        learned[String(id)] = n
      }
    }
    editor.learn(learned)
    return suggestedIds(names, known)
  }
  return { ready, take }
}

/**
 * The spell that goes: muted and struck through, with its icon and its card like the one that comes in (owner,
 * 2026-12-27: "i should be able to hover and see the old spell i currently have on the left ... so i can compare").
 */
function Outgoing({ name }: { name: string }): JSX.Element {
  const iconOf = useSpellIconOf()
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Box sx={{ display: 'flex', opacity: 0.6 }}>
        <SpellIcon iconId={iconOf(name)} />
      </Box>
      <SpellTooltip name={name} placement="right">
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary', textDecoration: 'line-through' }} data-testid="spell-suggest-swap-out">
          {name}
        </Typography>
      </SpellTooltip>
    </Stack>
  )
}

/** The suggested spell that comes in: the highlighted one, with its icon and card. */
function Incoming({ gem }: { gem: SuggestedGem }): JSX.Element {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <SpellIcon iconId={gem.iconId} />
      <SpellTooltip name={gem.name} placement="right">
        <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: 'success.main' }} data-testid="spell-suggest-swap-in">
          {gem.name}
        </Typography>
      </SpellTooltip>
    </Stack>
  )
}

/** The left column: the spell that goes, or the word for a one-sided change. */
function SwapLead({ s }: { s: SpellSwap<SuggestedGem> }): JSX.Element {
  if (s.kind === 'add' || s.out === undefined) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        add
      </Typography>
    )
  }
  if (s.kind === 'drop') {
    return (
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          drop
        </Typography>
        <Outgoing name={s.out} />
      </Stack>
    )
  }
  return <Outgoing name={s.out} />
}

/** One change: "your spell → suggested spell", "add X" or "drop Y" (owner, 2026-12-01: "highlight the spell that's being recommended"). */
function SwapRow({ s, exported }: { s: SpellSwap<SuggestedGem>; exported: boolean }): JSX.Element {
  const arrow = s.kind === 'upgrade' || s.kind === 'swap'
  return (
    <Stack
      direction="row"
      spacing={0.75}
      useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'wrap', py: 0.125 }}
      data-testid="spell-suggest-swap"
      data-kind={s.kind}
      data-out={s.out ?? ''}
      data-in={s.in?.name ?? ''}
    >
      <Box sx={{ width: '15rem', flexShrink: 0, display: 'flex', justifyContent: s.kind === 'add' ? 'flex-end' : 'flex-start', minWidth: 0 }}>
        <SwapLead s={s} />
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', width: 16, textAlign: 'center' }}>
        {arrow ? '→' : ''}
      </Typography>
      {s.in !== undefined && <Incoming gem={s.in} />}
      {s.kind === 'upgrade' && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-swap-gain">
          {s.gain ?? NEWER_SPELL}
        </Typography>
      )}
      {s.in?.seen === false && <UnseenChip exported={exported} />}
    </Stack>
  )
}

/** What both sides hold: one collapsed, dimmed line, opened on a click (owner, 2026-11-30: "dim them"). */
function Same({ gems }: { gems: readonly SuggestedGem[] }): JSX.Element | null {
  const open = useSpellSetsView().sameOpen
  if (gems.length === 0) return null
  return (
    <Box sx={{ opacity: 0.6, mt: 0.5 }} data-testid="spell-suggest-swaps-same">
      <Link
        component="button"
        variant="caption"
        underline="hover"
        color="text.secondary"
        onClick={() => setSpellSetsView({ sameOpen: !open })}
        aria-expanded={open}
        data-testid="spell-suggest-swaps-same-toggle"
      >
        {`${open ? '▾' : '▸'} ${sameLine(gems.length)}`}
      </Link>
      {open && (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', pl: 1.5, mt: 0.25 }} data-testid="spell-suggest-swaps-same-list">
          {gems.map((g) => (
            <Stack key={g.name} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <SpellIcon iconId={g.iconId} />
              <SpellTooltip name={g.name} placement="right">
                <Typography variant="caption">{g.name}</Typography>
              </SpellTooltip>
            </Stack>
          ))}
        </Stack>
      )}
    </Box>
  )
}

/** The compared set against the suggestion, for the fold's words and its panel. */
export interface SuggestedChanges {
  label: string
  picked: CompareChoice
  list: SpellSwapList<SuggestedGem>
}

/** The picked saved set (the closest until another is) against the suggestion; null with no saved set. */
export function useChanges(p: SaveQuestion, choices: readonly CompareChoice[]): SuggestedChanges | null {
  const stored = useSpellSetsView().compare
  const ranks = useObservedSpellRanks()
  const picked = choices.find((c) => c.key === stored) ?? choices.at(0)
  return useMemo(() => {
    if (picked === undefined) return null
    const { pairs } = pairSavedWithSuggested(picked.spells, p.set.gems, p.data.spells, { classes: p.classes, level: p.level, cap: p.cap, ranks })
    const found = swapsFromPairs(pairs)
    // What each change to a newer spell is for (owner, 2026-12-27: a swap "which has no benefit that i can see").
    const byName = new Map(p.data.spells.map((s) => [foldName(s.name), s] as const))
    const spell = (name: string | undefined): UnlockSpell | undefined => (name === undefined ? undefined : byName.get(foldName(name)))
    const swaps = found.swaps.map((s) => (s.kind === 'upgrade' ? { ...s, gain: swapGainWords(spell(s.out), spell(s.in?.name), p.level) } : s))
    const list = { ...found, swaps }
    return { label: changesLabel(picked.name, list.swaps.length), picked, list }
  }, [picked, p, ranks])
}

/** The changes fold: the picker, Overwrite, the rows that differ, what both hold. */
export function ChangesPanel({ diff, save, exported }: { diff: SuggestedChanges; save: SuggestedSaving; exported: boolean }): JSX.Element {
  const stored = useSpellSetsView().compare
  const { picked, list } = diff
  const { choices, editor } = save
  const target = picked.draftKey === undefined ? undefined : editor.sets.find((s) => s.key === picked.draftKey)
  return (
    <Box data-testid="spell-suggest-compare">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.75 }}>
        <TextField
          select
          size="small"
          label={picked === choices.at(0) && stored !== picked.key ? 'Closest saved set' : 'Compare with'}
          value={picked.key}
          onChange={(e) => setSpellSetsView({ compare: e.target.value })}
          sx={{ minWidth: 260, maxWidth: '100%' }}
          slotProps={{ htmlInput: { 'data-testid': 'spell-suggest-compare-set' } }}
        >
          {choices.map((c) => (
            <MenuItem key={c.key} value={c.key}>
              {c.label}
            </MenuItem>
          ))}
        </TextField>
        {target !== undefined && list.swaps.length > 0 && (
          <Button size="small" variant="outlined" onClick={() => save.overwrite(target.key)} data-testid="spell-suggest-closest-overwrite">
            {`Overwrite ${target.name}`}
          </Button>
        )}
      </Stack>
      <Box data-testid="spell-suggest-swaps">
        {list.swaps.map((s) => (
          <SwapRow key={`${s.kind}|${s.out ?? ''}|${s.in?.name ?? ''}`} s={s} exported={exported} />
        ))}
      </Box>
      <Same gems={list.same} />
    </Box>
  )
}

/** "Saved as" with the staged set's name, to rename it where it was saved. */
function SavedAs({ editor, fileName }: { editor: SpellSetEditor; fileName: string }): JSX.Element | null {
  const key = useStageState().savedAs[fileName]
  const saved = editor.sets.find((s) => s.key === key)
  if (saved === undefined) return null
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.75 }} data-testid="spell-suggest-saved-as">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Saved as
      </Typography>
      <TextField
        size="small"
        value={saved.name}
        onChange={(e) => editor.edit((s) => renameSet(s, saved.key, e.target.value), `rename:${saved.key}`)}
        slotProps={{ htmlInput: { 'aria-label': 'Rename the saved set', 'data-testid': 'spell-suggest-saved-name' } }}
        sx={{ width: 170 }}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>{`${String(saved.name.trim().length)}/${String(SPELL_SET_NAME_MAX)}`}</Typography>
    </Stack>
  )
}

/** What the set's name row, its notes and the changes fold share: the file's staged sets and the two saves. */
export interface SuggestedSaving {
  editor: SpellSetEditor
  choices: CompareChoice[]
  /** every spell of the suggestion has been looked up in the spell file */
  ready: boolean
  /** the name a new set takes: what was typed, else the standard one */
  name: string
  setName: (name: string) => void
  saveNew: () => void
  overwrite: (key: string) => void
  /** suggested spells the spell file lacks, left out of the last save */
  missing: readonly string[]
}

export function useSuggestedSave(p: SaveQuestion, file: SpellSetFile, names: Readonly<Record<string, string>>): SuggestedSaving {
  const editor = useSpellSetEditor(file, names)
  const me = useModule<CharacterSnap>('character')?.character?.name
  const reply = useWorkbenchFile().reply
  const [typed, setTyped] = useState<string | null>(null)
  const [missing, setMissing] = useState<string[]>([])
  const { ready, take } = useSuggestedIds(p.set, p.classes, editor)
  const name = typed ?? suggestedSetName(editor.sets, p.classes, p.set.kind)
  const suggestedNames = useMemo(() => p.set.gems.map((g) => g.name), [p.set.gems])
  const staged = useMemo(
    () => editor.sets.map((s) => ({ key: s.key, name: s.name, spells: s.gems.filter((g): g is number => g !== null).map(editor.nameOf) })),
    [editor.sets, editor.nameOf]
  )
  const allNames = useMemo(() => staged.flatMap((s) => s.spells), [staged])
  const newer = useMemo(() => olderRungs(allNames, p.data.spells, { classes: p.classes, level: p.level, cap: p.cap }), [allNames, p.data.spells, p.classes, p.level, p.cap])
  const choices = useMemo(
    () => compareChoices(file.file, staged, savedSetChoices(reply, me), { suggested: suggestedNames, newer }),
    [file.file, staged, reply, me, suggestedNames, newer]
  )
  const saveNew = (): void => {
    const got = take()
    const next = addSet(editor.sets, name, got.ids)
    editor.edit(() => next)
    const made = next.at(-1)
    if (made !== undefined) {
      markSavedAs(file.file, made.key)
      pickStaged(file.file, { key: made.key, gem: 0 })
    }
    setMissing(got.missing)
    setTyped(null)
  }
  const overwrite = (key: string): void => {
    const got = take()
    editor.edit((s) => fillSet(s, key, got.ids))
    pickStaged(file.file, { key, gem: 0 })
    setMissing(got.missing)
  }
  return { editor, choices, ready, name, setName: setTyped, saveNew, overwrite, missing }
}

/** The new set's name, Save as new set, Overwrite, and which file they save into. */
export function SaveActions({ save, file }: { save: SuggestedSaving; file: SpellSetFile }): JSX.Element {
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const own = useMemo(() => overwriteChoices(save.choices), [save.choices])
  const into = `Saves into ${file.character}, loadout ${String(file.loadout)}; staged until Send.`
  return (
    <>
      {/* Wide enough for a full 15-character name, like WR/MK/SH:Combat. */}
      <TextField
        size="small"
        value={save.name}
        onChange={(e) => save.setName(e.target.value)}
        slotProps={{ htmlInput: { 'aria-label': 'Name for the new set', 'data-testid': 'spell-suggest-save-name' }, input: { sx: { fontSize: 14 } } }}
        sx={{ width: 170, '& input': { py: 0.625 } }}
      />
      <Button size="small" variant="contained" disabled={!save.ready} onClick={save.saveNew} data-testid="spell-suggest-save-new">
        Save as new set
      </Button>
      <Button size="small" variant="outlined" disabled={!save.ready || own.length === 0} onClick={(e) => setMenu(e.currentTarget)} data-testid="spell-suggest-overwrite">
        Overwrite ▾
      </Button>
      <InfoTip title={into} label={into} testId="spell-suggest-save-into" />
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        {own.map((c) => (
          <MenuItem
            key={c.key}
            onClick={() => {
              save.overwrite(c.draftKey ?? '')
              setMenu(null)
            }}
            data-testid="spell-suggest-overwrite-item"
            data-set={c.label}
          >
            {c.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

/** What the last save left to see: its name, still editable, and the spells the file could not take. */
export function SaveNotes({ save, fileName }: { save: SuggestedSaving; fileName: string }): JSX.Element {
  return (
    <>
      <SavedAs editor={save.editor} fileName={fileName} />
      {save.missing.length > 0 && (
        <Typography variant="caption" component="p" sx={{ color: 'warning.main' }}>
          {`Not in your spell file, left out: ${save.missing.join(', ')}.`}
        </Typography>
      )}
    </>
  )
}
