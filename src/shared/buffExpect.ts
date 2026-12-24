// buffExpect.ts — BUFFS I EXPECT, PER CHARACTER (queue item 8, plan U5; owner 2026-12-22: "Queue it all and do it
// all"; the players' ask in research/2026-12-22-user-asks.md theme 5: "buffs I expect to have", red when gone).
//
// An extension of "Show checked buffs when missing" (shared/buffOverlayOptions.ts), not a second list: the checked
// lines stay the one app-wide allow-list, and a character may PIN some of them as the ones it expects. A character
// with pins gets the red missing reminder only for its pinned lines (still checked); a character with none keeps
// today's rule, a reminder for every checked buff. So a warrior and a shaman sharing one checked list each see only
// what they expect, and nobody who never pins sees any change.
//
// KEPT IN THE ALLOW-LIST'S OWN PREFERENCE (`BuffAllowPrefs.expect`, shared/buffAllow.ts): one store, one broadcast to
// every window, the same patch door. Keyed by main's character id (`characterKey`, the alias group's primary), lines by
// the allow-list's own key fold. Pure: imported by main (the normalizer) and both renderers.

/** character key → the spell line keys it expects. */
export type BuffExpectMap = Record<string, string[]>

/** Bounds against a hand-edited file, never a policy: one character per server, a few dozen buffs each. */
export const MAX_EXPECT_CHARACTERS = 64
export const MAX_EXPECT_LINES = 200

/** A storable character key: `<primary>_<server>`, lower-cased, short. */
function characterOk(raw: string): string | null {
  const k = raw.trim().toLowerCase()
  return k.length === 0 || k.length > 80 ? null : k
}

/** The stored map, cleaned through the allow-list's own line key (`lineKey`); undefined when nothing is pinned. */
export function normalizeBuffExpect(raw: unknown, lineKey: (raw: unknown) => string | null): BuffExpectMap | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const out: BuffExpectMap = {}
  for (const [rawChar, rawLines] of Object.entries(raw as Record<string, unknown>)) {
    const character = characterOk(rawChar)
    if (character === null || !Array.isArray(rawLines)) continue
    const lines = [...new Set(rawLines.map(lineKey).filter((k): k is string => k !== null))].slice(0, MAX_EXPECT_LINES).sort()
    if (lines.length > 0) out[character] = lines
    if (Object.keys(out).length >= MAX_EXPECT_CHARACTERS) break
  }
  return Object.keys(out).length === 0 ? undefined : out
}

/** A patch's pin: one line on or off for one character. */
export interface BuffExpectPatch {
  character: string
  line: string
  on: boolean
}

/** `current` with one pin set or cleared (not yet normalized: the caller's normalizer does that). */
export function applyBuffExpectPatch(current: BuffExpectMap | undefined, patch: unknown): BuffExpectMap | undefined {
  const p = patch as Partial<BuffExpectPatch> | null
  if (typeof p !== 'object' || p === null || typeof p.character !== 'string' || typeof p.line !== 'string' || typeof p.on !== 'boolean') return current
  const character = characterOk(p.character)
  if (character === null) return current
  const had = current?.[character] ?? []
  const lines = p.on ? [...had, p.line] : had.filter((l) => l !== p.line)
  return { ...current, [character]: lines }
}

/** The lines `character` expects, or null when it pins none (every checked buff counts, today's rule). */
export function expectedLines(expect: BuffExpectMap | undefined, character: string | null | undefined): ReadonlySet<string> | null {
  if (character === null || character === undefined) return null
  const lines = expect?.[character.toLowerCase()]
  return lines === undefined || lines.length === 0 ? null : new Set(lines)
}

/** The two maps agree (the allow-list's no-op-write check). */
export function sameBuffExpect(a: BuffExpectMap | undefined, b: BuffExpectMap | undefined): boolean {
  const ka = Object.keys(a ?? {})
  const kb = Object.keys(b ?? {})
  if (ka.length !== kb.length) return false
  return ka.every((k) => {
    const la = a?.[k] ?? []
    const lb = b?.[k]
    return la.length === lb?.length && la.every((l, i) => l === lb[i])
  })
}
