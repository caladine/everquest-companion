// achievements/useCompletedBook.ts: the achievements dump with the log's completions laid over it
// (shared/achievementLog.ts: complete when the dump says `C` OR the log says so). Every reader of the tree's
// done marks takes it from here, so the Achievements tab, the Unlocks tab and Needed here cannot differ.

import { useMemo } from 'react'
import { ACHIEVEMENT_LOG_MODULE, withLoggedAchievements, type AchievementLogSnap } from '@shared/achievementLog'
import { useModule } from '../../lib/useModule'
import { useAchievementBook, type BookData } from './useAchievementBook'

/** `dumped` is the file's own tree, for what only the file can say (which rows it printed). */
export function useCompletedBook(): BookData & { dumped: BookData['book'] } {
  const { book: dumped, readAt, ready } = useAchievementBook()
  const logged = useModule<AchievementLogSnap>(ACHIEVEMENT_LOG_MODULE)
  const book = useMemo(() => (dumped === null ? null : withLoggedAchievements(dumped, logged)), [dumped, logged])
  return { book, dumped, readAt, ready }
}
