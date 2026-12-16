import type { ReconcileResult } from "@/core/project/types"

export type { ReconcileResult } from "@/core/project/types"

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
    }
  /** A database file exists but neither it nor its backup can be read: nothing was opened or written. */
  | { kind: "corrupt" }
