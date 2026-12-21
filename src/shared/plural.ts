/** A count and its noun: "1 kill", "3 kills"; `many` for a plural that is not the noun plus "s". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${String(n)} ${n === 1 ? one : many}`
