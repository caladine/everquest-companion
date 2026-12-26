// An imported alert whose pattern the engine cannot run is refused: it would look fine and never fire.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeAlertDef } from '../src/shared/shareSchema'

const imported = (regex: string): unknown =>
  sanitizeAlertDef({ id: 'a', name: 'A', enabled: true, trigger: { type: 'raw', regex }, sound: { packId: 'p', soundId: 's' }, volume: 1, cooldownMs: 0 })

test('look-ahead, look-behind and back-references are refused; the same marks as plain text are not', () => {
  for (const regex of ['rat(?= dies)', '(?<!big )rat', '(rat) \\1']) assert.equal(imported(regex), null, regex)
  for (const regex of ['(?<who>\\w+) dies', '[(?=]rat', 'rat\\\\1']) assert.notEqual(imported(regex), null, regex)
})
