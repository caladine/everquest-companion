// useZoneLootData — what the Zone & loot overlay reads (owner, 2026-11-28): the zone's pack from
// main, the wish list's keys, the stat board in force, and the levels of the zone's spell scrolls. The modules (character, kills, consider,
// loot, respawn, combo) are read in ZoneLootOverlay.tsx with the shared `useOverlayModule`.

import { useEffect, useMemo, useReducer, useState } from 'react'
import type { ClassAbbr } from '@shared/classCombo'
import { spellLevelIndex, type ScrollLevelRow } from '@shared/lootScrolls'
import { scrollSpellName } from '@shared/scrollSpell'
import type { SpellClassLevel } from '@shared/spellLevels'
import { EMPTY_ZONE_LOOT_PACK, type ZoneLootPack } from '@shared/zoneLoot'
import { tierLens, type TierLens } from '@shared/zoneLootStats'
import { BIS_KEY, activeSetup, readBisPrefs } from '../features/gear/bisPrefs'
import { MANA_SIDE_KEY, readManaSide } from '../features/gear/manaSide'
import { useMetVersion } from '../lib/useMetInLog'

/** The zone's pack, asked again on every zone line and when the eras in play move (a box in
 *  Preferences > Expansions, or a release date passing: `useMetVersion`); empty before the log names
 *  a zone. */
export function useZonePack(zone: string): ZoneLootPack {
  const [pack, setPack] = useState<ZoneLootPack>(EMPTY_ZONE_LOOT_PACK)
  const era = useMetVersion()
  useEffect(() => {
    if (zone === '') {
      setPack(EMPTY_ZONE_LOOT_PACK)
      return
    }
    let alive = true
    void window.eqOverlay.getZoneLoot(zone).then(
      (p) => {
        if (alive) setPack(p)
      },
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [zone, era])
  return pack
}

/** The active character's wish list as item keys, kept fresh across windows, and the heart's toggle. */
export function useWishKeys(): { keys: ReadonlySet<string>; toggle: (name: string) => void } {
  const [keys, setKeys] = useState<ReadonlySet<string>>(() => new Set())
  useEffect(() => {
    let alive = true
    const read = (): void => {
      void window.eqOverlay.getWishKeys().then((k) => {
        if (alive) setKeys(new Set(k))
      })
    }
    read()
    const offChanged = window.eqOverlay.onWishlistChanged(read)
    const offChar = window.eqOverlay.onCharacter(read)
    return () => {
      alive = false
      offChanged()
      offChar()
    }
  }, [])
  const toggle = (name: string): void => {
    void window.eqOverlay.toggleWish(name).then((k) => setKeys(new Set(k)))
  }
  return { keys, toggle }
}

/**
 * The stat tiers: the player's Best in Slot board when they made one, else the board's default for
 * the current character's classes (Gear > Best in Slot, `eq.gear.tiers`). Read again when that tab
 * saves, in either window (a `storage` event).
 */
export function useTierLens(classes: readonly ClassAbbr[], enabled: boolean): TierLens | null {
  const [prefs, setPrefs] = useState(readBisPrefs)
  // Which of INT and WIS gives the mana (the sheet's answer, `manaSide.ts`) is read on each render; this asks for one.
  const [, sideMoved] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!enabled) return
    setPrefs(readBisPrefs())
    const onStorage = (e: StorageEvent): void => {
      if (e.key === BIS_KEY) setPrefs(readBisPrefs())
      if (e.key === MANA_SIDE_KEY) sideMoved()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [enabled])
  if (!enabled) return null
  const setup = activeSetup(prefs, classes)
  return tierLens(setup.board, classes, setup.split, readManaSide(classes))
}

/** The spells the pack's scrolls teach, each once, in pack order: what `useScrollLevels` asks main for. */
export function zoneScrollSpells(pack: ZoneLootPack): string[] {
  const out = new Set<string>()
  for (const m of pack.mobs)
    for (const d of m.drops) {
      const spell = scrollSpellName(d.name)
      if (spell !== undefined) out.add(spell)
    }
  return [...out]
}

const NO_LEVELS = (): undefined => undefined

/**
 * Each of the zone's scroll spells' classes and levels (owner Q30, 2026-12-22: "Go with your recommendations for as
 * many as you can"): one small ask per zone (`spells:scrollLevels`, only these spells, never the whole level unlock
 * dataset), answered off the main window's own data. Asked again when the EverQuest folder changes (another
 * spells_us.txt). Before the answer, or with no scrolls in the zone, no levels: the fold still lists the scrolls.
 */
export function useScrollLevels(spells: readonly string[]): (spell: string) => readonly SpellClassLevel[] | undefined {
  const [rows, setRows] = useState<readonly ScrollLevelRow[]>([])
  const asked = spells.join('|')
  useEffect(() => {
    setRows([])
    if (asked === '') return
    let alive = true
    const read = (): void => {
      void window.eqOverlay.getScrollLevels(asked.split('|')).then(
        (r) => {
          if (alive) setRows(r)
        },
        () => undefined
      )
    }
    read()
    const off = window.eqOverlay.onEqConfigChanged(read)
    return () => {
      alive = false
      off()
    }
  }, [asked])
  return useMemo(() => (rows.length === 0 ? NO_LEVELS : spellLevelIndex(rows)), [rows])
}
