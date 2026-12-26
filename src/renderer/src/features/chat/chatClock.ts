// chat/chatClock.ts — how the Chat tab spells a time (owner, 2026-12-26: "Chat should be in their local time and [12] hour
// style format, unless they chose to see it in 24 hour format and/or utc"). The table's rows and gap bands, the panel's
// dividers and its hover times all go through this, so one message never shows two times. The choice is
// chatPrefs.ts `useChatClock`; the tests are tests/chatClock.test.mts.

import { createContext } from 'react'
import { formatDateTime, formatTime, localDayKey } from '../../lib/formatDate'

export interface ChatClock {
  h24: boolean
  utc: boolean
}

export const CHAT_CLOCK_DEFAULT: ChatClock = { h24: false, utc: false }

export function readChatClock(raw: unknown): ChatClock {
  if (typeof raw !== 'object' || raw === null) return CHAT_CLOCK_DEFAULT
  const r = raw as Record<string, unknown>
  return { h24: r.h24 === true, utc: r.utc === true }
}

export const ChatClockContext = createContext<ChatClock>(CHAT_CLOCK_DEFAULT)

/** `h23`, not `hour12: false`: that spells midnight 24:05. */
const base = (c: ChatClock): Intl.DateTimeFormatOptions => ({ ...(c.h24 ? { hourCycle: 'h23' } : { hour12: true }), ...(c.utc ? { timeZone: 'UTC' } : {}) })
const HM = { hour: '2-digit', minute: '2-digit' } as const
const DAY = { month: 'short', day: 'numeric' } as const

/** A table row's time: "12/26, 08:09:12 PM". */
export const chatRowTime = (t: number, c: ChatClock): string => formatDateTime(t, { month: 'numeric', day: 'numeric', ...HM, second: '2-digit', ...base(c) })

/** A bubble's time, on hover or clicked: "Dec 26, 08:09:12 PM", and "UTC" when it is. */
export const chatBubbleTime = (t: number, c: ChatClock): string => formatDateTime(t, { ...DAY, ...HM, second: '2-digit', ...base(c) }) + (c.utc ? ' UTC' : '')

const time = (t: number, c: ChatClock): string => formatTime(t, { ...(c.h24 ? { hour12: undefined } : {}), ...HM, ...base(c) })

export const chatStamp = (t: number, c: ChatClock): string => formatDateTime(t, { ...DAY, ...HM, ...base(c) })

const dayOf = (t: number, c: ChatClock): string => (c.utc ? new Date(t).toISOString().slice(0, 10) : localDayKey(t))

/** `t` beside `other`: the time alone on the same day, else with its date. */
export const chatTimeBeside = (t: number, other: number, c: ChatClock): string => (dayOf(t, c) === dayOf(other, c) ? time(t, c) : chatStamp(t, c))
