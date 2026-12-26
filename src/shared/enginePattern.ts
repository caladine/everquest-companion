/**
 * Does a pattern JavaScript accepts use something the engine's matcher (the Rust `regex` crate) has
 * not got: lookaround or a back-reference? Such an alert never fires. A `(?=` inside `[...]` and an
 * escaped backslash before a digit are ordinary text, so the pattern is walked rather than searched.
 */
export function engineCannotRun(src: string): boolean {
  let inClass = false
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '\\') {
      if (/^(?:[1-9]|k<)/.test(src.slice(i + 1))) return true
      i++
    } else if (inClass) inClass = src[i] !== ']'
    else if (src[i] === '[') inClass = true
    else if (/^\(\?<?[=!]/.test(src.slice(i, i + 4))) return true
  }
  return false
}
