/** The errors of the export pipeline (ADR-0026): every failure becomes one with a stable reason code. */

import { TileRenderError } from "./tiled-render.service"
import type { ExportFailureCode } from "@/core/export/types"

/** A photo that could not be exported, with a stable reason code the UI translates. */
export class ExportJobError extends Error {
  constructor(
    readonly code: ExportFailureCode,
    cause?: unknown
  ) {
    super(`export-${code}`)
    this.name = "ExportJobError"
    this.cause = cause
  }
}

/**
 * Maps any failure to an {@link ExportJobError}.
 * @param err - The failure.
 * @param fallback - Code for errors of unknown origin.
 * @returns The typed error.
 */
export function asJobError(err: unknown, fallback: ExportFailureCode): ExportJobError {
  if (err instanceof ExportJobError) return err
  const name = (err as Error | undefined)?.name
  if (name === "AbortError") return new ExportJobError("cancelled", err)
  if (name === "ExportStorageError" || name === "QuotaExceededError") return new ExportJobError("storage", err)
  if (err instanceof TileRenderError) return new ExportJobError("render", err)
  return new ExportJobError(fallback, err)
}
