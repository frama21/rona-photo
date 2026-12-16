import type { ExportDestination, ExportFailureCode, ExportRunResult, ExportSite } from "@/core/export/types"
import type { ImageRecord } from "@/core/entities/image-record"
import type { ExportSettings } from "@/core/entities/preset"
import type { ExportCheckpoint } from "./export-checkpoint.types"

export type { ExportDestination, ExportDestinationKind } from "@/core/export/types"

export interface ExportResult extends ExportRunResult {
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
  /** What is left of a paused batch (the stored checkpoint may belong to a later export by then). */
  resume?: ExportCheckpoint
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
