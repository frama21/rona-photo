/** Size/depth guards applied before parsing untrusted input (SRS-NFR-018, Security.md §7). */

export class InputLimitError extends Error {}

/**
 * Throws when `bytes` exceeds `max`; call before reading/parsing, not after.
 * @param bytes - The input size in bytes.
 * @param max - The allowed maximum.
 * @param what - What the input is, for the error message.
 */
export function assertSize(bytes: number, max: number, what: string): void {
  if (bytes > max) throw new InputLimitError(`${what} is too large (${bytes} bytes, limit ${max}).`)
}

/**
 * True when a parsed JSON value's nesting depth is within `max` — objects and arrays count,
 * scalars don't. Walked with an explicit stack (not recursion) so a maximally-nested input
 * can't blow the call stack before the depth check even runs; bounded because the input's
 * byte size is capped upstream by `assertSize`.
 * @param value - The parsed JSON value.
 * @param max - The maximum nesting depth.
 * @returns True when the depth is within the limit.
 */
export function isWithinJsonDepth(value: unknown, max: number): boolean {
  const stack: Array<{ v: unknown; d: number }> = [{ v: value, d: 0 }]
  while (stack.length > 0) {
    const { v, d } = stack.pop()!
    if (d > max) return false
    if (v === null || typeof v !== "object") continue
    for (const child of Object.values(v)) stack.push({ v: child, d: d + 1 })
  }
  return true
}
