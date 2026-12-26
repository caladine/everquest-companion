// overlay/useLogSwitched.ts: call `onSwitch` when this overlay's world is swapped for ANOTHER log (logSwitch.ts;
// a rebuild of the same log is not one). A zone-session id restarts per log, so the meters drop their zone pick.

import { useEffect, useRef } from 'react'
import { logSwitch } from './logSwitch'

export function useLogSwitched(onSwitch: () => void): void {
  const cb = useRef(onSwitch)
  cb.current = onSwitch
  useEffect(() => {
    let alive = true
    const log = logSwitch()
    const off = window.eqOverlay.onCharacter((c) => {
      if (log.switched(c)) cb.current()
    })
    // Which log is active now, so the first character frame can be told from a switch.
    void window.eqOverlay.logReadReport().then(
      (report) => {
        if (alive) log.seed(report.logFile)
      },
      () => undefined
    )
    return () => {
      alive = false
      off()
    }
  }, [])
}
