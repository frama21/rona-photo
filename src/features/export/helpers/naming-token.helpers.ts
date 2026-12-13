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

/**
 * Keeps a name to one path segment: separators and NUL become `_`, and `.` or `..` can never be the whole name.
 * @param name - A file name.
 * @returns The name, safe to create in a folder.
 */
export const safeName = (name: string): string => {
  const flat = name.replace(/[\\/\0]/g, "_")
  return /^\.+$/.test(flat) ? "_" : flat
}
