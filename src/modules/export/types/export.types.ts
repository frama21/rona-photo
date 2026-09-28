import type { ExportFailureCode } from "@/core/export/types/export-job.types"

export interface ExportResult {
  exported: number
  /** Translated reason plus its stable code (for diagnostics and the failure list). */
  failed: Array<{ fileName: string; reason: string; code?: ExportFailureCode | "missing-original" }>
  cancelled: boolean
  /** RAW photos exported at their embedded preview's resolution (LibRaw could not run). */
  embeddedPreview?: number
  /** Stopped because the folder's write permission lapsed; the checkpoint allows resuming. */
  paused?: boolean
}

/**
 * Where a batch lands (UID §14.3 "Location"). Chosen ONCE per export — a
 * per-file save picker would mean one dialog per photo.
 */
/** `share`: phones and tablets — finished files wait in the export queue and go out through the share sheet. */
export type ExportDestinationKind = "folder" | "downloads" | "source" | "share"

export interface ExportDestination {
  kind: ExportDestinationKind
  /** Required for 'folder'; picked by the user via pickExportFolder(). */
  directory?: FileSystemDirectoryHandle | null
}

/** Which body the export dialog shows: the settings, or the watermark editor with its preview. */
export type ExportView = "main" | "watermark"
