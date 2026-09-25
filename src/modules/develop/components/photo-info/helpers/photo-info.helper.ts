/**
 * Capitalises a value for display ("—" for none).
 * @param s - The value.
 * @returns The display text.
 */
export function cap(s: string): string {
  return s === "none" ? "—" : s.charAt(0).toUpperCase() + s.slice(1)
}
