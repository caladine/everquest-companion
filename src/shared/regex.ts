/** A literal string escaped for use inside a RegExp source: every metacharacter matches itself. */
export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
