/** The middle value of `xs` (the mean of the two middle values for an even count). `xs` is not
 *  changed; an empty list gives NaN. */
export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}
