// The temp game folder and the few mobs the in-game map pack tests share (communityPack.test.mts, communityPackChoices.test.mts).

import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PACK_FOLDER } from '../src/main/maps/packFolder'
import { packMarkers, packSources } from '../src/renderer/src/features/maps/packMarkers'
import { type MapMarker, type MarkerKind } from '../src/shared/mapMarkers'
import type { MobEntry } from '../src/shared/mobTypes'
import type { QuestEntry } from '../src/shared/types'
import type { ZonePort } from '../src/shared/zoneTravel'

// The game's own Befallen seam, as its default map writes it (befallen_1.txt).
export const SEAM = 'P -31.9430, 75.5264, -0.8014, 150, 0, 200, 3, to_West_Commonlands'
export const BASE = 'L -200.0000, 0.0000, 0.0000, 300.0000, 1000.0000, -90.6200, 128, 128, 128\r\nL 1.5, 2.25, 3, 4, 5, 6, 0, 0, 255\r\n'

export const mark = (kind: MapMarker['kind'], x: number, y: number, label: string): MapMarker => ({ kind, x, y, label })

/** A temp game folder with two default maps and another author's pack; `run` gets it, and it is removed after. */
export async function withGame(run: (g: { root: string; maps: string; pack: string }) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'eq-pack-'))
  const maps = join(root, 'maps')
  mkdirSync(join(maps, 'brewall'), { recursive: true })
  writeFileSync(join(maps, 'befallen.txt'), BASE)
  writeFileSync(join(maps, 'befallen_1.txt'), `${SEAM}\r\n`)
  writeFileSync(join(maps, 'Crushbone.txt'), BASE)
  writeFileSync(join(maps, 'brewall', 'befallen_1.txt'), 'P 1, 1, 0, 0, 0, 0, 2, Somebody_Elses_Label\r\n')
  try {
    await run({ root, maps, pack: join(maps, PACK_FOLDER) })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** Every file under a folder with its text, so "nothing else changed" is one compare. */
export function snapshot(dir: string, skip: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(f.parentPath, f.name)
    if (f.isFile() && !path.startsWith(skip)) out[path] = readFileSync(path, 'latin1')
  }
  return out
}

export const MARKS: MapMarker[] = [
  mark('succor', -35, 75, 'Succor'),
  { ...mark('named', 161, 795, 'Kahaptra Z`Taj (22)'), z: -70 },
  mark('merchant', 10, 20, 'Merchant Kweili'),
  mark('merchant', 10.2, 20.1, 'Merchant Kwein')
]

export const mob = (name: string, o: Partial<MobEntry> = {}): MobEntry => ({ page: name, name, level: '5', zones: ['Befallen'], loc: [{ ns: -10, ew: 20 }], ...o })
/** Whose quests they are: Giver a monk's, Giving Shop one of three classes, a lost soul anyone's. */
export const QUESTS: QuestEntry[] = [
  { name: 'Q1', page: 'Q1', giver: 'Giver', classes: ['Monk'] },
  { name: 'Q2', page: 'Q2', giver: 'Giving Shop (Befallen), Nobody', classes: ['Monk', 'Rogue', 'Bard'] },
  { name: 'Q3', page: 'Q3', giver: 'a lost soul', classes: ['All'] }
]
export const GIVERS = new Set(['Giver', 'Giving Shop', 'a lost soul'])
export const NPCS: [MobEntry, MarkerKind[]][] = [
  [mob('Boss', { drops: ['Sword'] }), ['named']],
  [mob('orc hatchetman', { drops: ['Axe'] }), ['other']],
  [mob('orc king of old', { raidTarget: true }), ['named']],
  [mob('a skeleton', { drops: ['Bone'] }), ['unnamed']],
  [mob('a gnome merchant', { merchant: true, loc: [{ ns: -300, ew: 0 }] }), ['merchant', 'unnamed']],
  [mob('a lost soul', { loc: [{ ns: -400, ew: 0 }] }), ['quest', 'unnamed']],
  [mob('a dracoliche', { raidTarget: true, drops: ['Bone'] }), ['named']],
  [mob('Giver'), ['quest']],
  [mob('Giving Shop', { merchant: true }), ['quest', 'merchant']],
  [mob('Shop', { merchant: true }), ['merchant']],
  [mob('Bank', { class: 'Banker' }), ['banker']],
  [mob('Post', { class: 'Parcels Merchant', merchant: true }), ['parcel', 'merchant']],
  [mob('Trainer', { class: 'GM Warrior', drops: ['Sword'] }), ['guildmaster', 'named']],
  [mob('Guard Bob', { drops: ['Sword'] }), ['guard']],
  [mob('Townsperson'), ['townsfolk']]
]
export const PORTS: ZonePort[] = (['druid', 'item'] as const).map((via) => ({ zone: 'befallen', zoneName: 'Befallen', via, spell: via, group: false, at: { x: 1, y: 2 } }))
export const sources = (extra: MobEntry[] = []): ReturnType<typeof packSources> => packSources({ catalog: [...NPCS.map(([m]) => m), ...extra], voidlings: [], ports: PORTS, quests: QUESTS, era: true })
export const befallen = (kinds: readonly MarkerKind[]): MapMarker[] => packMarkers(sources(), kinds).zones.find((z) => z.zone === 'befallen')?.markers ?? []
