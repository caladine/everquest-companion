// useCrawlStatus - the Dungeon Crawl line's status with its running clock (shared/crawlKills.ts crawlStatus), for the
// Overview's crawl strip and the Dungeon Crawl overlay alike. The clock ticks once a second only while a run is going
// (competitor plan W6, owner 2026-12-22): a finished or abandoned run redraws on nothing. In lib/ so the overlay bundle
// can use it.

import { useMemo } from 'react'
import { crawlElapsed, crawlStatus, type CrawlKillsSnap, type CrawlStatus } from '@shared/crawlKills'
import { useSecondsClock } from './useSecondsClock'

export function useCrawlStatus(snap: CrawlKillsSnap): CrawlStatus | null {
  const now = useSecondsClock(snap.live !== null && crawlElapsed(snap.live, Date.now()) !== null)
  return useMemo(() => crawlStatus(snap, now), [snap, now])
}
