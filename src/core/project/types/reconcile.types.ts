import type { ScannedFile } from "@/core/storage/types"

/** What reconciling a project database with its folder found. */
export interface ReconcileResult {
  /** Files no record claims: to be imported as new photos. */
  toImport: ScannedFile[]
  /** Records matched to a file (including re-linked ones). */
  restored: number
  /** Of those, photos that carry edits. */
  edited: number
  /** Records re-linked to a file at a different path (same name and size). */
  relinked: number
  /** Records whose file is gone: kept, flagged missing. */
  missing: number
}

/** The counts of the summary: everything of a `ReconcileResult` but the files to import. */
export type ReconcileCounts = Omit<ReconcileResult, "toImport">
