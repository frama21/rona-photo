import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"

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

/** What "Open folder" did with the folder. */
export type OpenFolderOutcome =
  /** Cancelled at the picker. */
  | null
  /** No database in the folder: a new, empty project — the caller scans and imports everything. */
  | { kind: "new"; projectId: string; handle: FileSystemDirectoryHandle }
  /** A database was found and loaded; `reconcile.toImport` holds the files still to import. */
  | {
      kind: "restored"
      projectId: string
      handle: FileSystemDirectoryHandle
      readOnly: boolean
      reconcile: ReconcileResult
      /** The shared catalog: `none` when absent; `readonly`/`corrupt` mean it is shown but never written. */
      catalog: "none" | "valid" | "readonly" | "corrupt"
    }
  /** A database file exists but neither it nor its backup can be read: nothing was opened or written. */
  | { kind: "corrupt" }
