// steps.ts — WORK THAT CAN STOP FOR BREATH: a long pure sum written as a generator that yields now and then, so the
// window can draw in between (renderer lib/useSteps.ts) while a test or a script just runs it to its end. Pure.

export type Steps<T> = Generator<undefined, T, undefined>

/** The whole of it, at once. */
export function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const at = steps.next()
    if (at.done === true) return at.value
  }
}

/** Runs on until `ms` have passed; the answer once there is one. `now` is the clock. */
export function runFor<T>(steps: Steps<T>, ms: number, now: () => number): { value: T } | null {
  const end = now() + ms
  for (;;) {
    const at = steps.next()
    if (at.done === true) return { value: at.value }
    if (now() >= end) return null
  }
}
