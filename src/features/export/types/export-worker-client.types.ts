import type { ExportPhaseEvent, PhotoExportResult, PhotoProgress } from "@/core/export/types"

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
