import type { ImageRecord } from "@/shared/entities/image-record"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import type { ReconcileResult } from "../types/reconcile.types"

/**
 * Matches the photos a project database remembers against the files found in its folder, without ever dropping a
 * record. The stable key is the folder-relative path (identical on every device); a record whose path is gone is
 * re-linked to an unclaimed file with the same name and size (a moved/renamed-folder photo), and otherwise flagged
 * missing with all its edits kept. Files no record claims are returned to be imported as new photos.
 * Mutates `images` (`missing`, and `relativePath` for a re-link).
 * @param images - The database's photo records.
 * @param scanned - The files found in the folder.
 * @returns The files to import as new, and the counts for the summary.
 */
export function reconcileWithFolder(images: ImageRecord[], scanned: ScannedFile[]): ReconcileResult {
  const byPath = new Map(scanned.map(s => [s.relativePath, s]))
  const claimed = new Set<string>()
  const unmatched: ImageRecord[] = []
  let restored = 0
  let edited = 0

  for (const img of images) {
    // Enhanced .DNGs live in browser storage, not in the folder: never flagged by a folder look-up.
    if (img.enhanced) {
      img.missing = false
      restored++
      if (img.processed) edited++
      continue
    }
    if (byPath.has(img.relativePath)) {
      claimed.add(img.relativePath)
      img.missing = false
      restored++
      if (img.processed) edited++
    } else {
      unmatched.push(img)
    }
  }

  // Second pass: same file name and size, exactly one candidate on each side.
  const free = scanned.filter(s => !claimed.has(s.relativePath))
  let relinked = 0
  let missing = 0
  for (const img of unmatched) {
    const candidates = free.filter(
      s => !claimed.has(s.relativePath) && s.file.name === img.fileName && s.file.size === img.fileSize
    )
    const rivals = unmatched.filter(o => o.fileName === img.fileName && o.fileSize === img.fileSize)
    if (candidates.length === 1 && rivals.length === 1) {
      claimed.add(candidates[0].relativePath)
      img.relativePath = candidates[0].relativePath
      img.missing = false
      restored++
      relinked++
      if (img.processed) edited++
    } else {
      img.missing = true
      missing++
    }
  }

  return { toImport: scanned.filter(s => !claimed.has(s.relativePath)), restored, edited, relinked, missing }
}
