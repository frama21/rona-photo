/** The export batch (PRD FR-EXP-003): one export at a time, one photo at a time. */

import { markRawDecodeFailed } from "@/core/codecs/decode/services"
import { serialQueue } from "@/core/helpers"
import { buildFileName } from "@/core/export/helpers"
import type { ExportRun, ExportRunHooks } from "@/core/export/types"
import { buildPhotoJob } from "./export-job.service"
import { ExportPhotoError } from "./export-photo-error.service"
import { resolveTarget } from "./export-target.service"

/** One export at a time: they share the worker, the checkpoint and the share sheet. */
const inTurn = serialQueue()
/** Exports that run or wait. */
let exporting = 0

/**
 * Whether an export asked for now has to wait.
 * @returns True while another one runs or waits.
 */
export const exportAhead = (): boolean => exporting > 0

/**
 * Runs an export after the exports asked for before it.
 * @param job - The export.
 * @returns What the job returns.
 */
export async function inExportTurn<T>(job: () => Promise<T>): Promise<T> {
  exporting++
  try {
    return await inTurn(job)
  } finally {
    exporting--
  }
}

/**
 * A short, file-name-free description of why a photo failed, for Copy diagnostics: the failure code plus the
 * underlying DOM error name (NotAllowedError, NotFoundError, QuotaExceededError…).
 * @param err - The error.
 * @returns For example "write NotAllowedError".
 */
function failureDetail(err: unknown): string {
  const code = err instanceof ExportPhotoError ? err.code : "unexpected"
  const cause = err instanceof ExportPhotoError ? err.cause : err
  const name = cause instanceof Error ? cause.name : ""
  return name && name !== "ExportPhotoError" ? `${code} ${name}` : code
}

/**
 * Exports one photo of the batch.
 * @param run - The batch.
 * @param hooks - What the batch asks of its caller.
 * @param i - The photo's index.
 * @returns True when the batch must pause.
 */
async function exportOnePhoto(run: ExportRun, hooks: ExportRunHooks, i: number): Promise<boolean> {
  const { images, settings, result, signal } = run
  const image = images[i]
  const sequence = run.sequenceOf?.get(image.id) ?? i + 1
  const fileName = buildFileName(settings.namingTemplate, image, sequence, settings.format)
  const trace = hooks.trace(image, i)
  /**
   * Deletes this photo's partial file in the destination folder (set once the target exists).
   * @returns When done.
   */
  let remove: () => Promise<void> = async () => undefined
  /**
   * Stops the photo in the worker (set once it is there).
   * @returns Nothing.
   */
  let stop: () => void = () => undefined
  try {
    const { place, target, remove: removePartial } = await resolveTarget(run.site, fileName, image)
    remove = removePartial
    // Guard (ADR-0032): the camera-look match is fitted first, so the file carries what Develop shows.
    const matched = await hooks.prepare(image)
    if (matched.missing) {
      result.matchMissing = (result.matchMissing ?? 0) + 1
      trace.record({ phase: "prepare", at: 0, durationMs: 0, warning: "match-missing" })
    }
    const { job, transfer } = await buildPhotoJob(matched.image, run, target)
    if (signal.aborted) throw new ExportPhotoError("cancelled")
    const photo = hooks.exportPhoto(job, transfer, {
      onProgress: p => hooks.progress(i, p.band / p.bands),
      onPhase: trace.record
    })
    stop = photo.cancel
    signal.addEventListener("abort", stop)
    const out = await photo.done
    const deliverStart = performance.now()
    await hooks.deliver(out.file, place.path, target, image, place.inProject)
    result.written.push({ imageId: image.id, path: place.path, inProject: place.inProject })
    trace.record({ phase: "deliver", at: 0, durationMs: performance.now() - deliverStart })
    if (out.fromEmbeddedPreview) {
      markRawDecodeFailed(image.id)
      result.embeddedPreview = (result.embeddedPreview ?? 0) + 1
      trace.record({ phase: "decode", at: 0, durationMs: 0, warning: "embedded-preview-source" })
    }
    if (out.backend === "cpu") {
      result.cpuFallback = (result.cpuFallback ?? 0) + 1
      trace.record({ phase: "render-band", at: 0, durationMs: 0, backend: "cpu", warning: "cpu-fallback" })
    }
    trace.finish("ok")
    result.exported++
    hooks.done(i)
    return false
  } catch (err) {
    const cancelled = err instanceof ExportPhotoError && err.code === "cancelled"
    await remove()
    if (!cancelled) trace.record({ phase: "prepare", at: 0, durationMs: 0, error: failureDetail(err) })
    trace.finish(cancelled ? "cancelled" : "failed")
    if (!cancelled) return hooks.failed(image, err, sequence)
    result.cancelled = true
    return false
  } finally {
    signal.removeEventListener("abort", stop)
  }
}

/**
 * Runs one batch. Photos, project and settings are the ones of the call: edits, or another project, do not change an
 * export that is on its way. The worker is released whatever happens.
 * @param run - The batch; its result is filled in.
 * @param hooks - What the batch asks of its caller.
 */
export async function runExportBatch(run: ExportRun, hooks: ExportRunHooks): Promise<void> {
  const { images, result, signal } = run
  try {
    for (let i = 0; i < images.length; i++) {
      if (signal.aborted) {
        result.cancelled = true
        break
      }
      if (await exportOnePhoto(run, hooks, i)) {
        result.paused = true
        break
      }
      if (!result.cancelled) hooks.advance(images[i].id)
      hooks.progress(i, 1)
    }
  } finally {
    hooks.dispose()
  }
}
