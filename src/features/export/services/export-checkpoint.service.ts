import { EXPORT_CHECKPOINT_KEY } from "@/features/export/constants/export-checkpoint.constants"
import type { ExportCheckpoint } from "@/features/export/types/export-checkpoint.types"

/**
 * Saves the batch checkpoint (tolerating blocked storage: resume is then just unavailable).
 * @param cp - The checkpoint, or null to clear it.
 */
export function writeExportCheckpoint(cp: ExportCheckpoint | null): void {
  try {
    if (cp) sessionStorage.setItem(EXPORT_CHECKPOINT_KEY, JSON.stringify(cp))
    else sessionStorage.removeItem(EXPORT_CHECKPOINT_KEY)
  } catch {
    // Storage blocked.
  }
}

/**
 * The checkpoint of a batch that did not finish, if any.
 * @returns The checkpoint, or null.
 */
export function readExportCheckpoint(): ExportCheckpoint | null {
  try {
    const raw = sessionStorage.getItem(EXPORT_CHECKPOINT_KEY)
    const cp = raw ? (JSON.parse(raw) as ExportCheckpoint) : null
    return cp && Array.isArray(cp.remaining) && cp.remaining.length > 0 ? cp : null
  } catch {
    return null
  }
}

/**
 * The checkpoint after one photo finished (successfully or not): it leaves the remaining list.
 * @param cp - The current checkpoint.
 * @param imageId - The finished photo.
 * @returns The next checkpoint, or null when the batch is done.
 */
export function advanceCheckpoint(cp: ExportCheckpoint, imageId: string): ExportCheckpoint | null {
  const remaining = cp.remaining.filter(id => id !== imageId)
  return remaining.length > 0 ? { ...cp, remaining } : null
}

/**
 * The checkpoint of a batch interrupted by a reload or a killed tab, if any (its finished outputs are kept by the
 * startup cleanup).
 * @returns The batch id, or null.
 */
export function pendingExportJobId(): string | null {
  return readExportCheckpoint()?.jobId ?? null
}
