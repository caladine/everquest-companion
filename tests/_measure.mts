import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { arialAtlas, ttfAtlas, TTF_DRAW, type FontAtlas, type TtfDraw } from '../src/main/shot/fontAtlas.ts'
import { exactCells } from '../src/main/shot/fontMerge.ts'
import { readFont, type FontCell } from '../src/main/shot/fontReader.ts'
import { catalogTexts, resolveIl, wordCounts } from '../src/main/shot/fontWords.ts'
import { readPng } from './shotPng.mts'
const SHOTS = join(import.meta.dirname, 'fixtures', 'shots')
const items = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'main', 'data', 'items.json'), 'utf8')) as { items: Record<string, object> }
const counts = wordCounts(catalogTexts(Object.values(items.items)))
/** The proof of concept's transcriptions: one array per window row, a row's cells left to right. */
const WIND = [
  ['Windstriker +10'], ['Lore Equipped, No Trade, Placeable'], ['Class: RNG'], ['Race: ALL'], ['Range'],
  ['Tier: 10 / 10'], ['This item cannot be upgraded.'],
  ['Size: MEDIUM', 'HP: 100', 'Base Dmg: 90'], ['Weight: 0.4', 'Accuracy: +25%', 'Delay: 60'], ['Skill: Archery', 'Ratio: 1.5'], ['Range: 300'],
  ['Strength: 15', 'SV. Void: 10'], ['Agility: 15'], ['Dexterity: 15'], ['Modified', 'Windstriker +10'],
  ['Ornamentation: empty'], ['Focus Exaltation: Idol of the Underking (Exaltation)'], ['Click Exaltation: Rain Caller (Exaltation)'],
  ['Worn Exaltation: empty'], ['Proc Exaltation: empty'], ['Focus Effect: Improved Healing III'], ['Click Effect: Firestrike (Must Equip)'],
  ['Cast Time: Instant'], ['Required Level: 40'], ['Cooldown: 120 seconds'], ['This item is placeable in yards, guild yards, houses and guild halls.']
]
const TRUTH: Record<string, string[][]> = {
  'ruined-robe.png': [
    ['Ruined Robe'], ['Lore Equipped, No Trade, Temporary'], ['Class: NEC WIZ MAG ENC'], ['Race: ALL'], ['Chest'],
    ['Size: MEDIUM', 'AC: 1'], ['Weight: 2.0'], ['Charisma: -20', 'SV. Magic: -15'], ['SV. Fire: -15'], ['SV. Cold: -15'],
    ['SV. Disease: -15'], ['SV. Poison: -15'], ['Unmodified']
  ],
  'black-lizard-scale.png': [['Black Lizard Scale'], ['Quest'], ['Class: None'], ['Race: None'], ['Size: MEDIUM'], ['Weight: 2.0'], ['Unmodified'], ['Value: 3 silver 8 copper']],
  'lizardman-mystic-scale.png': [['Lizardman Mystic Scale'], ['No Trade, Quest'], ['Class: ALL'], ['Race: ALL'], ['Size: SMALL'], ['Weight: 0.1'], ['Unmodified']],
  'vial-of-swamp-water.png': [['Vial of Swamp Water'], ['No Trade, Quest'], ['Class: None'], ['Race: None'], ['Size: TINY'], ['Weight: 1.0'], ['Unmodified']],
  'shrubbery-lore.png': [['Ordinary Plant']],
  'surefall-fletching-kit.png': [
    ['Surefall Fletching Kit'], ['No Trade'], ['Class: ALL'], ['Race: ALL'], ['Karana'], ['Size: SMALL'], ['Weight: 0.1'],
    ['Capacity: 8'], ['Size Cap: GIANT'], ['Unmodified'], ['Container: CLOSED.']
  ],
  'windstriker-ground.png': WIND,
  'windstriker-sky.png': WIND
}

/** The cheapest edit of `pat` into any part of `txt`. */
function fitDist(pat: string, txt: string): number {
  let prev = new Array<number>(txt.length + 1).fill(0)
  for (let i = 1; i <= pat.length; i++) {
    const cur = [i]
    for (let j = 1; j <= txt.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (pat[i - 1] === txt[j - 1] ? 0 : 1))
    prev = cur
  }
  return Math.min(...prev)
}

/**
 * The owner's windows of 2026-11-28, transcribed by eye the same way. Left out: the Modified /
 * Unmodified box's item name, which sits on the box's own art and is no text the font can match.
 */
const LATER: Record<string, string[][]> = {
  'talisman-of-kejaar-kerrath-10-augmented.png': [
    ['Talisman of Kejaar Kerrath +10'], ['Lore Equipped, No Trade'], ['Class: ALL'], ['Race: ALL'], ['Neck'],
    ['Tier: 10 / 10'], ['This item cannot be upgraded.'], ['Size: TINY'], ['Weight: 0.1'],
    ['SV. Void: 10', 'HP Regen: 12'], ['Mana Regen: 12'], ['End Regen: 12'], ['Modified'],
    ['Ornamentation: empty'], ['Focus Exaltation: Black Alloy Medallion (Exaltation)'], ['Click Exaltation: empty'],
    ['Worn Exaltation: empty'], ['Proc Exaltation: empty'], ['Focus Effect: Mana Preservation II']
  ],
  'bloodstar-pendant-8.png': [
    ['Bloodstar Pendant +8'], ['Lore Equipped, No Trade'], ['Class: WAR CLR PAL RNG SHD DRU MNK BRD ROG'], ['NEC WIZ MAG ENC'], ['Race: ALL'], ['Neck'],
    ['Tier 8', '43 / 256'], ['This item can be upgraded.'], ['Size: TINY', 'AC: 13'], ['Weight: 0.1'],
    ['Strength: 17', 'SV. Magic: 13'], ['Intelligence: 17', 'SV. Fire: 13'], ['Wisdom: 17', 'SV. Cold: 13'], ['Charisma: 17', 'SV. Disease: 13'],
    ['SV. Poison: 13'], ['SV. Void: 8'], ['Unmodified'],
    ['Focus Exaltation: empty'], ['Click Exaltation: empty'], ['Worn Exaltation: empty'], ['Proc Exaltation: empty']
  ]
}

/** Characters wrong against the transcription: each cell's cheapest edit into any line read. */
function wrong(file: string, lines: readonly string[]): { wrong: number; total: number } {
  const read = lines.map((l) => l.replace(/\s+/g, ' ').trim())
  let w = 0
  let total = 0
  for (const c of (TRUTH[file] ?? LATER[file]).flat()) {
    w += Math.min(c.length, ...read.map((l) => fitDist(c, l)))
    total += c.length
  }
  return { wrong: w, total }
}

/** Cells as lines, one per row of the font reader's layout. */
function rowLines(cells: readonly FontCell[]): string[] {
  const rows = new Map<number, FontCell[]>()
  for (const c of cells) rows.set(c.box.y, [...(rows.get(c.box.y) ?? []), c])
  return [...rows.values()].map((r) => r.map((c) => resolveIl(c.text, counts)).join('   '))
}
const gdi = arialAtlas()!
const files = [...Object.keys(TRUTH), ...Object.keys(LATER)]
function measure(name: string, a: FontAtlas): void {
  let advDiff = 0, err = 0, n = 0
  const diffs: string[] = []
  for (const [ch, g] of Object.entries(gdi.glyphs)) {
    const h = a.glyphs[ch]
    if (h.adv !== g.adv) { advDiff++; diffs.push(`${ch}:${g.adv}/${h.adv}`) }
  }
  let font = 0, exact = 0, total = 0
  const per: string[] = []
  for (const f of files) {
    const r = readFont(readPng(join(SHOTS, f)), a)
    const w = wrong(f, rowLines(r.cells)); const e = wrong(f, rowLines(exactCells(r)))
    font += w.wrong; exact += e.wrong; total += w.total
    per.push(`${f.slice(0, 14)} s${r.scale} f${w.wrong} e${e.wrong}`)
  }
  console.log(`${name}: asc ${a.ascent} desc ${a.descent} advDiff ${advDiff} [${diffs.join(' ')}] font wrong ${font} exact-only wrong ${exact} of ${total}`)
  if (process.env.PER) console.log('  ' + per.join('\n  '))
}
measure('gdi', gdi)
const lib = readFileSync(process.env.LIB!)
const ari = readFileSync('C:/Windows/Fonts/arial.ttf')
const draws: Record<string, TtfDraw> = JSON.parse(process.env.DRAWS ?? 'null') ?? { cleartype: TTF_DRAW, gray: { sub: 1, fir: [1], tap: 0 } }
for (const [k, d] of Object.entries(draws)) { measure(`liberation ${k}`, ttfAtlas(lib, d)); if (!process.env.NOARIAL) measure(`arial.ttf ${k}`, ttfAtlas(ari, d)) }
