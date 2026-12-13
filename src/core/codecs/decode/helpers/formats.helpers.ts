/**
 * Lower-case extension without the dot ("" when there is none).
 * @param name - The file name.
 * @returns The extension.
 */
export function fileExtension(name: string): string {
  const i = name.lastIndexOf(".")
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ""
}
