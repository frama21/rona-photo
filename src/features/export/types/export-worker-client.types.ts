import type { PhotoExportResult, PhotoProgress } from "@/core/export/types/export-job.types"
import type { ExportPhaseEvent } from "@/core/export/types/export-trace.types"

/** A photo waiting for the worker. */
export interface Pending {
  resolve: (result: PhotoExportResult) => void
  reject: (err: Error) => void
  onProgress?: (p: PhotoProgress) => void
  onPhase?: (e: ExportPhaseEvent) => void
}

/** Progress and trace callbacks for one photo. */
export interface PhotoCallbacks {
  onProgress: (p: PhotoProgress) => void
  onPhase: (e: ExportPhaseEvent) => void
}
