import type { ImageRecord } from "@/core/entities/image-record"
import type { ExportSettings } from "@/core/entities/preset"
import { FILE_EXTENSIONS } from "@/core/export/constants"

/**
 * Keeps a name to one path segment: separators and NUL become `_`, and `.` or `..` can never be the whole name.
 * @param name - A file name.
 * @returns The name, safe to create in a folder.
 */
export const safeName = (name: string): string => {
  const flat = name.replace(/[\\/\0]/g, "_")
  return /^\.+$/.test(flat) ? "_" : flat
}

/**
 * The export file name from a template: `{OriginalName}`, `{Sequence}`, `{Date}`, plus the format's extension.
 * @param template - The naming template.
 * @param image - The photo.
 * @param sequence - Its position in the batch.
 * @param format - The export format.
 * @returns The file name.
 */
export function buildFileName(
  template: string,
  image: ImageRecord,
  sequence: number,
  format: ExportSettings["format"]
): string {
  // The photo's name comes from the project database (untrusted): it must stay one file name, never a path.
  const base = safeName(image.fileName.replace(/\.[^.]+$/, ""))
  const date = new Date().toISOString().slice(0, 10)
  const name =
    template
      .replaceAll("{OriginalName}", base)
      .replaceAll("{Sequence}", String(sequence).padStart(3, "0"))
      .replaceAll("{Date}", date)
      .trim() || base
  return `${safeName(name)}.${FILE_EXTENSIONS[format] ?? "png"}`
}
