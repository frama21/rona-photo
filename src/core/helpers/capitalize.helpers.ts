/**
 * Upper-cases the first letter.
 * @param word - The word.
 * @returns The capitalised word.
 */
export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}
