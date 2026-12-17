import type { ImageRecord } from "@/core/entities/image-record"
import type { ScannedFile } from "@/core/storage/types"
import type { ReconcileCounts, ReconcileResult } from "../types"

/**
 * Counts a photo as found again.
 * @param img - The photo (mutated: no longer missing).
 * @param counts - The summary counts (mutated).
 */
function restore(img: ImageRecord, counts: ReconcileCounts): void {
  img.missing = false
  counts.restored++
  if (img.processed) counts.edited++
}

/**
 * First pass: a photo whose path is still in the folder stays linked.
 * @param images - The database's photo records.
 * @param byPath - The scanned files by relative path.
 * @param claimed - Paths a record has claimed (mutated).
 * @param counts - The summary counts (mutated).
 * @returns The photos whose path is gone.
 */
function claimByPath(
  images: ImageRecord[],
  byPath: ReadonlyMap<string, ScannedFile>,
  claimed: Set<string>,
  counts: ReconcileCounts
): ImageRecord[] {
  const unmatched: ImageRecord[] = []
  for (const img of images) {
    // Enhanced .DNGs live in browser storage, not in the folder: never flagged by a folder look-up.
    if (img.enhanced) {
      restore(img, counts)
    } else if (byPath.has(img.relativePath)) {
      claimed.add(img.relativePath)
      restore(img, counts)
    } else {
      unmatched.push(img)
    }
  }
  return unmatched
}

/**
 * Second pass: same file name and size, exactly one candidate on each side. The rest is flagged missing.
 * @param unmatched - The photos whose path is gone.
 * @param scanned - The files found in the folder.
 * @param claimed - Paths a record has claimed (mutated).
 * @param counts - The summary counts (mutated).
 */
function relinkByName(
  unmatched: ImageRecord[],
  scanned: ScannedFile[],
  claimed: Set<string>,
  counts: ReconcileCounts
): void {
  const free = scanned.filter(s => !claimed.has(s.relativePath))
  for (const img of unmatched) {
    const candidates = free.filter(
      s => !claimed.has(s.relativePath) && s.file.name === img.fileName && s.file.size === img.fileSize
    )
    const rivals = unmatched.filter(o => o.fileName === img.fileName && o.fileSize === img.fileSize)
    if (candidates.length === 1 && rivals.length === 1) {
      claimed.add(candidates[0].relativePath)
      img.relativePath = candidates[0].relativePath
      restore(img, counts)
      counts.relinked++
    } else {
      img.missing = true
      counts.missing++
    }
  }
}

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
  const counts: ReconcileCounts = { restored: 0, edited: 0, relinked: 0, missing: 0 }
  relinkByName(claimByPath(images, byPath, claimed, counts), scanned, claimed, counts)
  return { toImport: scanned.filter(s => !claimed.has(s.relativePath)), ...counts }
}
