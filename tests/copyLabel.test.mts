import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyLabel } from '../src/renderer/src/lib/clipboard.ts'

test('a copy result stands only for the text it was made from', () => {
  assert.equal(copyLabel(null, 'Heal set'), 'Copy as text')
  assert.equal(copyLabel({ text: 'Heal set', ok: true }, 'Heal set'), 'Copied')
  assert.equal(copyLabel({ text: 'Heal set', ok: false }, 'Heal set'), 'Copy failed')
  assert.equal(copyLabel({ text: 'Heal set', ok: true }, 'Damage set'), 'Copy as text')
  assert.equal(copyLabel({ text: 'Heal set', ok: false }, 'Damage set'), 'Copy as text')
})
