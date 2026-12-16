import type { ExportFailureCode } from "@/core/export/types"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportSettings } from "@/shared/entities/preset"
import type { ExportCheckpoint } from "./export-checkpoint.types"
import type { ExportSite } from "./export-target.types"

export interface ExportResult {
  exported: number
  /** Translated reason plus its stable code (for diagnostics and the failure list). */
  failed: Array<{
    fileName: string
    reason: string
    code?: ExportFailureCode | "missing-original"
    /** Which photo, so a retry can find it again. */
    imageId: string
    /** Its `{Sequence}` number in the batch, kept on a retry so it never overwrites a file that succeeded. */
    sequence: number
  }>
  cancelled: boolean
  /** The files written, as paths below the folder they went to, and inside the project folder when they are in it. */
  written: Array<{ imageId: string; path: string; inProject: string | null }>
  /** RAW photos exported at their embedded preview's resolution (LibRaw could not run). */
  embeddedPreview?: number
  /** Photos exported by the CPU fallback (no GPU backend worked in the worker): crop and core adjustments only. */
  cpuFallback?: number
  /** RAW photos whose camera-look match (ADR-0032) could not be fitted before export, so they lack it. */
  matchMissing?: number
  /** Stopped because the folder's write permission lapsed; the checkpoint allows resuming. */
  paused?: boolean
  /** What is left of a paused batch (the stored checkpoint may belong to a later export by then). */
  resume?: ExportCheckpoint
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

/** Shared state of one running batch. */
export interface ExportBatch {
  images: ImageRecord[]
  /** The project they belong to, whichever is open by now. */
  projectId: string
  site: ExportSite
  settings: ExportSettings
  destination: ExportDestination
  jobId: string
  opId: string
  share: boolean
  /** Aborted by this batch's own cancel. */
  signal: AbortSignal
  startedAt: number
  result: ExportResult
  /** `{Sequence}` numbers fixed by an earlier run (a retry of the failed photos); default is the batch position. */
  sequenceOf?: ReadonlyMap<string, number>
}
