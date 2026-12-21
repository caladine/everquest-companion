/** One formatter, made once: `format` is what `n.toLocaleString('en-US')` does, without building a formatter per call. */
const EN_US = new Intl.NumberFormat('en-US')

/** A count with the thousands comma ("12,345"), as `n.toLocaleString('en-US')` writes it. */
export const fmtCount = (n: number): string => EN_US.format(n)
