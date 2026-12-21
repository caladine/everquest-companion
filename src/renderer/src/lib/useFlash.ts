// lib/useFlash.ts — a short "Copied" moment: a flag that turns itself off `ms` after it was turned on,
// with the timer cleared when the flag goes off or the component unmounts (no state set on an
// unmounted component). Turning it on while it is already on keeps the first timer, so the moment
// ends `ms` after the first click. The CopyButton idiom, shared by every copy chip.

import { useEffect, useState } from 'react'

export function useFlash(ms = 1500): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setOn(false), ms)
    return () => clearTimeout(t)
  }, [on, ms])
  return [on, setOn]
}
