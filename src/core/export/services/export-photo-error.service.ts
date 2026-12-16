import type { ExportFailureCode } from "@/core/export/types"

/** A photo that failed to export, with the pipeline's reason code (worded by the UI). */
export class ExportPhotoError extends Error {
  constructor(
    readonly code: ExportFailureCode,
    options?: { cause?: unknown }
  ) {
    super(code, options)
    this.name = "ExportPhotoError"
  }
}
