/**
 * Upper-cases the first letter.
 * @param s - The text.
 * @returns The capitalised text.
 */
export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
