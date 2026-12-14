/**
 * Limits a percentage to 0-100.
 * @param value - The percentage.
 * @returns The clamped percentage.
 */
export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}
