// pageDied.ts: what the player is told when the main window's page has died and will not be reloaded by itself.
//
// The page plays every alert sound and voice, so left dead it silences them for the rest of the session. The first
// death is reloaded without a word (windowErrors.ts). A second within a minute is not, or a page that dies as it
// loads would be reloaded for ever: the player is asked instead, so every further reload is one click of theirs.
//
// The page cannot draw the message (it is what died), so it is a system message box. No electron here: the box,
// the reload and the quit are handed in, and tests/pageDied.test.mts drives the whole rule.

export interface PageDiedQuestion {
  type: 'error'
  title: string
  message: string
  detail: string
  buttons: string[]
  defaultId: number
  cancelId: number
  noLink: true
}

const RELOAD = 0
const QUIT = 1

/** Closing the box or Esc reloads too: no answer may leave the window dead. */
export const PAGE_DIED_QUESTION: PageDiedQuestion = {
  type: 'error',
  title: 'EQ Legends Companion CE',
  message: 'The main window stopped working twice in a minute.',
  detail: 'Alert sounds and voices are off until you reload it. If it keeps stopping, quit and start the app again.',
  buttons: ['Reload', 'Quit'],
  defaultId: RELOAD,
  cancelId: RELOAD,
  noLink: true
}

export interface PageDiedDeps {
  ask: (question: PageDiedQuestion) => Promise<{ response: number }>
  reload: () => void
  quit: () => void
  /** The box could not be shown. */
  failed: (err: unknown) => void
}

/** The question, one box at a time. */
export function createPageDiedNotice(deps: PageDiedDeps): () => void {
  let asking = false
  return () => {
    if (asking) return
    asking = true
    void deps
      .ask({ ...PAGE_DIED_QUESTION, buttons: [...PAGE_DIED_QUESTION.buttons] })
      .then(
        ({ response }) => {
          // Before the answer is acted on: the reloaded page may die again at once, and that is asked about too.
          asking = false
          if (response === QUIT) deps.quit()
          else deps.reload()
        },
        (err: unknown) => {
          asking = false
          deps.failed(err)
        }
      )
  }
}
