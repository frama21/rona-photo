import type { ImportSummary } from "@/shared/services/catalog"
import { fileExtension, sidecarInfo } from "@/core/storage/helpers/filesystem-api.helper"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import { IMPORTABLE_EXTENSIONS, MAX_DRAG_DROP_DEPTH, MAX_DRAG_DROP_ENTRIES } from "@/app/config/app.config"
import { InputLimitError } from "@/shared/services/input-limits.service"
import type { t as Translate } from "@/shared/i18n"

/**
 * Grabs the dropped entries synchronously — DataTransferItems go stale after an await.
 * @param items - The drop's data transfer items.
 * @returns A directory entry, or else the file, per dropped file item.
 */
export function droppedEntries(items: DataTransferItemList): Array<FileSystemEntry | File> {
  const entries: Array<FileSystemEntry | File> = []
  for (const item of Array.from(items)) {
    if (item.kind !== "file") continue
    const entry = item.webkitGetAsEntry?.()
    const value = entry ?? item.getAsFile()
    if (value) entries.push(value)
  }
  return entries
}

/**
 * Collects the importable files (and sidecars) among dropped entries, walking folders.
 * @param entries - The dropped entries.
 * @param includeSubfolders - Whether to descend into subfolders.
 * @param collected - Accumulator.
 */
export async function collectDropped(
  entries: Array<FileSystemEntry | File>,
  includeSubfolders: boolean,
  collected: ScannedFile[]
): Promise<void> {
  for (const entry of entries) {
    if (!(entry instanceof File)) {
      await walkEntry(entry, "", includeSubfolders, collected)
    } else if (IMPORTABLE_EXTENSIONS.has(fileExtension(entry.name)) || sidecarInfo(entry.name)) {
      collected.push({ file: entry, relativePath: entry.name })
    }
  }
}

// ---- Legacy webkit entry traversal (drag & drop of folders) --------------

/**
 * Reads every entry of a dropped directory (readEntries returns them in batches).
 * @param reader - The directory reader.
 * @returns All entries.
 */
export function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = []
    /** Reads the next batch until the reader returns an empty one. */
    const readBatch = () => {
      reader.readEntries(batch => {
        if (batch.length === 0) {
          resolve(all)
        } else {
          all.push(...batch)
          readBatch()
        }
      }, reject)
    }
    readBatch()
  })
}

/**
 * Depth ≤ MAX_DRAG_DROP_DEPTH, entries ≤ MAX_DRAG_DROP_ENTRIES (SRS-NFR-018): stop and report instead of hanging on a
 *  pathological or malicious drop (e.g. a deeply-nested symlink loop faked through the drag API).
 * @param entry - The dropped file or folder.
 * @param prefix - Relative path so far.
 * @param recursive - Whether to descend into subfolders.
 * @param out - Collects the files found.
 * @param depth - Current nesting depth.
 */
export async function walkEntry(
  entry: FileSystemEntry,
  prefix: string,
  recursive: boolean,
  out: ScannedFile[],
  depth = 0
): Promise<void> {
  if (out.length >= MAX_DRAG_DROP_ENTRIES) throw new InputLimitError("Too many files in this drop")
  if (depth > MAX_DRAG_DROP_DEPTH) throw new InputLimitError("This folder is nested too deeply")
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject))
    // Keep sidecars too — attachSidecars pairs them to their image afterwards.
    if (IMPORTABLE_EXTENSIONS.has(fileExtension(file.name)) || sidecarInfo(file.name)) {
      out.push({ file, relativePath: prefix + file.name })
    }
  } else if (entry.isDirectory && (recursive || prefix === "")) {
    // Always enter a directly dropped folder; recurse deeper only when asked.
    const children = await readAllEntries((entry as FileSystemDirectoryEntry).createReader())
    for (const child of children) {
      await walkEntry(child, `${prefix}${entry.name}/`, recursive, out, depth + 1)
    }
  }
}

/**
 * Appends newly added files, skipping ones already listed (same path and size).
 * @param prev - The files already listed.
 * @param next - The files just added.
 * @returns The merged list.
 */
export function dedupeMerge(prev: ScannedFile[], next: ScannedFile[]): ScannedFile[] {
  const seen = new Set(prev.map(f => `${f.relativePath}:${f.file.size}`))
  return [...prev, ...next.filter(f => !seen.has(`${f.relativePath}:${f.file.size}`))]
}

/**
 * The toast description for an import result: duplicates, unsupported files and errors.
 * @param summary - The import summary.
 * @param t - The translate function.
 * @returns The description.
 */
export function summaryDescription(summary: ImportSummary, t: typeof Translate): string {
  const parts: string[] = []
  if (summary.skippedDuplicates > 0) {
    parts.push(t("import.import-dialog.duplicates-skipped", { count: summary.skippedDuplicates }))
  }
  if (summary.rawCataloged > 0) {
    parts.push(t("import.import-dialog.raw-cataloged", { count: summary.rawCataloged }))
  }
  const otherUnsupported = summary.unsupported - summary.rawCataloged
  if (otherUnsupported > 0) {
    parts.push(t("import.import-dialog.unsupported-files", { count: otherUnsupported }))
  }
  if (summary.errors.length > 0) {
    // The first reason, so "1 failed" is not a dead end (a storage error, a corrupt file…)
    parts.push(t("import.import-dialog.failed-count", { count: summary.errors.length }), summary.errors[0].message)
  }
  return parts.join(" · ")
}
