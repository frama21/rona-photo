/** Pure index math for the roving-focus hook. */

/**
 * Index to focus after a navigation key.
 * @param key - The pressed key (Home, End, or the next/previous arrow).
 * @param from - The currently focused index.
 * @param length - Number of items.
 * @param next - The key that moves forward.
 * @param loop - Whether to wrap at the ends.
 * @returns The target index.
 */
export function targetIndex(key: string, from: number, length: number, next: string, loop: boolean): number {
  if (key === "Home") return 0
  if (key === "End") return length - 1
  if (key === next) {
    if (from + 1 < length) return from + 1
    return loop ? 0 : from
  }
  if (from - 1 >= 0) return from - 1
  return loop ? length - 1 : from
}
