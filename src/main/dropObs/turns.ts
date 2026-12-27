// dropObs/turns.ts — one user of the wiki session at a time: a drain step or a sign-in the player asked
// for. Both sign in on the same client, and a second sign-in clears the first one's cookies midway, so
// a correct password read as refused. A step skips its turn while anything runs; a sign-in waits.

export interface Turns {
  /** Something runs or waits for its turn. */
  busy: () => boolean
  /** Run `work` once everything before it has ended. */
  run: <T>(work: () => Promise<T>) => Promise<T>
}

export function createTurns(): Turns {
  let last: Promise<unknown> = Promise.resolve()
  let open = 0
  return {
    busy: () => open > 0,
    run: async (work) => {
      open += 1
      const mine = last.then(work)
      last = mine.catch(() => undefined)
      try {
        return await mine
      } finally {
        open -= 1
      }
    }
  }
}
