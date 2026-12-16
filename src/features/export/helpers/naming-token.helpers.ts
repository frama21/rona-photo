/**
 * Inserts text into a value at a selection (replacing it), or at the end when there is none.
 * @param value - The current text.
 * @param token - The text to insert.
 * @param start - Selection start, or null.
 * @param end - Selection end, or null.
 * @returns The new text and where the cursor goes.
 */
export function insertAtCursor(
  value: string,
  token: string,
  start: number | null,
  end: number | null
): { value: string; caret: number } {
  const a = start ?? value.length
  const b = end ?? a
  return { value: value.slice(0, a) + token + value.slice(b), caret: a + token.length }
}

export { safeName } from "@/core/export/helpers"
