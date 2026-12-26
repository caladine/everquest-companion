// The Chat tab's times: 12-hour and local unless the player chose 24-hour, UTC or both (owner, 2026-12-26).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHAT_CLOCK_DEFAULT, chatBubbleTime, chatRowTime, chatStamp, chatTimeBeside, readChatClock } from '../src/renderer/src/features/chat/chatClock'

const plain = (s: string): string => s.replace(/\u202f/g, ' ')
/** Eight in the evening and five past midnight, on this PC's own clock. */
const EVENING = new Date(2026, 11, 26, 20, 9, 12).getTime()
const MIDNIGHT = new Date(2026, 11, 27, 0, 5, 0).getTime()

test('nothing chosen, or a broken setting: 12-hour and local', () => {
  for (const raw of [undefined, null, 'x', {}, { h24: 1, utc: 'yes' }]) assert.deepEqual(readChatClock(raw), CHAT_CLOCK_DEFAULT)
  assert.equal(plain(chatRowTime(EVENING, CHAT_CLOCK_DEFAULT)), '12/26, 08:09:12 PM')
  assert.equal(plain(chatTimeBeside(EVENING, EVENING - 60_000, CHAT_CLOCK_DEFAULT)), '08:09 PM')
  assert.equal(plain(chatStamp(EVENING, CHAT_CLOCK_DEFAULT)), 'Dec 26, 08:09 PM')
})

test('24-hour: midnight is 00, never 24, and another day brings its date', () => {
  const c = readChatClock({ h24: true })
  assert.equal(chatRowTime(EVENING, c), '12/26, 20:09:12')
  assert.equal(chatTimeBeside(MIDNIGHT, MIDNIGHT + 1, c), '00:05')
  assert.equal(chatTimeBeside(MIDNIGHT, EVENING, c), 'Dec 27, 00:05')
})

test('UTC, in either format; the day is UTC too', () => {
  const t = Date.UTC(2026, 11, 27, 1, 9, 12)
  assert.equal(chatRowTime(t, { h24: true, utc: true }), '12/27, 01:09:12')
  assert.equal(plain(chatBubbleTime(t, { h24: false, utc: true })), 'Dec 27, 01:09:12 AM UTC')
  assert.equal(chatTimeBeside(t, Date.UTC(2026, 11, 26, 23, 50), { h24: true, utc: true }), 'Dec 27, 01:09')
  assert.equal(chatTimeBeside(t, Date.UTC(2026, 11, 27, 0, 10), { h24: true, utc: true }), '01:09')
})
