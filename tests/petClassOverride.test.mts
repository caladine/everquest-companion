// The Pet Den's classes set by hand (Malkil, 2026-12-18: "allow the user to override their
// character's classes by selecting them manually"). The tab runs the shared per-character class pin
// (`useFollowingClasses`, gear/gearData.ts) under its own key, `eq.pets.classes`; the resolution is
// the pure `readClassPin` / `withClassPin` / `withoutClassPin` in gear/areaMemory.ts, pinned here:
// detected vs set by hand, the way back to detection, and one character's pick never reaching
// another's. The last test runs the result through the Pet Den's own inputs (slot count, class rule).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ClassAbbr } from '../src/shared/classCombo'
import { readClassPin, withClassPin, withoutClassPin, type GearClassPins } from '../src/renderer/src/features/gear/areaMemory'
import { petSlotCount } from '../src/shared/pets/petFacts'
import { petSetup } from '../src/shared/pets/petSetup'

const DETECTED: ClassAbbr[] = ['RNG', 'WIZ', 'MAG']
const malkil = { name: 'Malkil', server: 'legends' }
const twink = { name: 'Twink', server: 'legends' }

test('nothing set by hand: the Pet Den follows the detected loadout, the same array', () => {
  const r = readClassPin(null, malkil, DETECTED)
  assert.equal(r.classes, DETECTED, 'the detected array itself, so memos keyed on it hold')
  assert.equal(r.following, true)
  assert.equal(r.offer, null)
})

test('set by hand: the pick wins over detection and is labelled as such (not following)', () => {
  const pins = withClassPin(null, 'Malkil', ['WAR', 'MNK', 'SHM'])
  const r = readClassPin(pins, malkil, DETECTED)
  assert.deepEqual(r.classes, ['WAR', 'MNK', 'SHM'])
  assert.equal(r.following, false, 'the tab shows "Classes set by hand"')
  assert.deepEqual(r.offer, DETECTED, 'the detected loadout is still known beside it')
  // A pick equal to detection is still a pick: the label stays, nothing is offered.
  const same = readClassPin(withClassPin(null, 'Malkil', ['MAG', 'RNG', 'WIZ']), malkil, DETECTED)
  assert.equal(same.following, false)
  assert.equal(same.offer, null)
  // Picking nothing by hand is a statement too (no classes), not "follow detection".
  const none = readClassPin(withClassPin(null, 'Malkil', []), malkil, DETECTED)
  assert.deepEqual(none.classes, [])
  assert.equal(none.following, false)
})

test('Use detected classes: the pick is removed, so a later loadout swap is read again', () => {
  const pins = withClassPin(null, 'Malkil', ['WAR', 'MNK', 'SHM'])
  const back = withoutClassPin(pins, malkil, 'Malkil')
  assert.equal(back, null, 'nothing left: the stored key is removed')
  const r = readClassPin(back, malkil, DETECTED)
  assert.equal(r.following, true)
  assert.equal(r.classes, DETECTED)
  const swapped: ClassAbbr[] = ['RNG', 'WIZ', 'ENC']
  assert.equal(readClassPin(back, malkil, swapped).classes, swapped, 'detection moves the tab again')
})

test('per character: one character`s pick never reaches another, and a reset keeps the other`s', () => {
  let pins: GearClassPins | null = withClassPin(null, 'Malkil', ['WAR', 'MNK', 'SHM'])
  pins = withClassPin(pins, 'Twink', ['DRU'])
  assert.deepEqual(readClassPin(pins, malkil, DETECTED).classes, ['WAR', 'MNK', 'SHM'])
  assert.deepEqual(readClassPin(pins, twink, DETECTED).classes, ['DRU'])
  const other = { name: 'Fresh', server: 'legends' }
  assert.equal(readClassPin(pins, other, DETECTED).following, true, 'a character with no pick follows detection')
  pins = withoutClassPin(pins, malkil, 'Malkil')
  assert.deepEqual(pins, { Twink: ['DRU'] }, 'only Malkil`s pick goes')
  assert.equal(readClassPin(pins, malkil, DETECTED).following, true)
  assert.deepEqual(readClassPin(pins, twink, DETECTED).classes, ['DRU'])
})

test('an alias reads its primary`s pick, and a reset drops the alias`s own older entry too', () => {
  const alias = { name: 'Malk', server: 'legends', primary: 'Malkil', aliases: ['Malkil', 'Malk'] }
  assert.deepEqual(readClassPin(withClassPin(null, 'Malkil', ['WAR']), alias, DETECTED).classes, ['WAR'])
  // A pick saved under the alias's own name before its key followed the primary still reads...
  const old = withClassPin(null, 'Malk', ['SHM'])
  assert.deepEqual(readClassPin(old, alias, DETECTED).classes, ['SHM'])
  // ...and "Use detected classes" takes it away as well, or the reset would not reset.
  assert.equal(withoutClassPin(old, alias, 'Malkil'), null)
})

test('the hand-set classes move the Pet Den`s own inputs: the slot count and the class rule', () => {
  const byHand = readClassPin(withClassPin(null, 'Malkil', ['WAR', 'MNK', 'SHM']), malkil, DETECTED).classes
  assert.equal(petSlotCount(DETECTED), 7, 'detected RNG/WIZ/MAG: 4 base + MAG 3')
  assert.equal(petSlotCount(byHand), 5, 'set by hand WAR/MNK/SHM: 4 base + SHM 1')
  const rankOf = (): number | undefined => undefined
  assert.deepEqual(petSetup(['shm'], byHand, 50, rankOf).rule.mine, ['WAR', 'MNK', 'SHM'], 'the class rule reads the hand-set classes')
})
