/** Adobe Camera Raw (`crs:`) key tables: the single mapping used by both the writer and the reader (SDD §4.1 xmp-map). */

/**
 * Upper-cases the first letter.
 * @param word - The word.
 * @returns The capitalised word.
 */
export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}
