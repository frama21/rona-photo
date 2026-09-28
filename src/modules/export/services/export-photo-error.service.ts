import type { ExportFailureCode } from "@/core/export/types/export-job.types"

/** A photo that failed in the export worker, with the pipeline's reason code (translated by the UI). */
export class ExportPhotoError extends Error {
  constructor(
    readonly code: ExportFailureCode,
    options?: { cause?: unknown }
  ) {
    super(code, options)
    this.name = "ExportPhotoError"
  }
}
