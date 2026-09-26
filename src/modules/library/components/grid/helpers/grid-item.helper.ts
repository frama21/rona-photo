/**
 * The file's extension in capitals, for the badge.
 * @param fileName - The file name.
 * @returns The extension, or `?`.
 */
export function fileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".")
  return dot >= 0 ? fileName.slice(dot + 1).toUpperCase() : "?"
}
