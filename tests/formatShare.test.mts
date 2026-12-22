import test from 'node:test'
import assert from 'node:assert/strict'
import { formatShare } from '../src/renderer/src/lib/formatRate'

test('a row\u2019s share of the fight reads as a whole percentage', () => {
  assert.equal(formatShare(340, 1000), '34%')
  assert.equal(formatShare(1000, 1000), '100%')
})

test('a small share is not shown as nothing, and an empty fight divides by nothing', () => {
  assert.equal(formatShare(1, 1000), '<1%')
  assert.equal(formatShare(0, 1000), '0%')
  assert.equal(formatShare(0, 0), '0%')
})
