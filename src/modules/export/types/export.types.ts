export interface ExportResult {
  exported: number
  failed: Array<{ fileName: string; reason: string }>
  cancelled: boolean
}

/**
 * Where a batch lands (UID §14.3 "Location"). Chosen ONCE per export — a
 * per-file save picker would mean one dialog per photo.
 */
export type ExportDestinationKind = "folder" | "downloads" | "source"

export interface ExportDestination {
  kind: ExportDestinationKind
  /** Required for 'folder'; picked by the user via pickExportFolder(). */
  directory?: FileSystemDirectoryHandle | null
}
