/**
 * The order of an import (PRD FR-CAT-002): photos are processed a few at a time but are checked for duplicates and
 * added to the project strictly in order, in growing batches (1, 2, 4, 8). Cancelling keeps what was already added and
 * discards the photo in flight; a project that is left gets nothing more.
 */
import { isNearDuplicate, type ImageRecord } from "@/core/entities/image-record"
import { errorMessage, markImport } from "@/core/helpers"
import { storage } from "@/core/storage/services"
import type { ScannedFile } from "@/core/storage/types"
import { FLUSH_MAX, IMPORT_LEFT, NEAR_DUPLICATE_MAX_BITS } from "../constants"
import type { ImportRun, ImportSummary, Processed } from "../types"

/**
 * The summary of an import that has done nothing yet.
 * @returns The summary.
 */
export function emptyImportSummary(): ImportSummary {
  return {
    imported: 0,
    skippedDuplicates: 0,
    unsupported: 0,
    rawCataloged: 0,
    errors: [],
    importedIds: [],
    cancelled: false
  }
}

/**
 * Drops a duplicate (by pHash, when asked) or queues the record for the project, counting it in the summary.
 * @param job - The import.
 * @param record - The imported record.
 * @param scanned - Its file.
 * @param out - The running summary and pending batch (both mutated).
 */
async function keepOrSkip(
  job: ImportRun,
  record: ImageRecord,
  scanned: ScannedFile,
  out: { summary: ImportSummary; batch: ImageRecord[] }
): Promise<void> {
  const { summary } = out
  if (job.skipDuplicates && isNearDuplicate(record.phash, job.knownHashes, NEAR_DUPLICATE_MAX_BITS)) {
    summary.skippedDuplicates++
    await storage.deleteAssetsFor(job.projectId, record.id)
    return
  }
  try {
    await job.originals?.keep(record, scanned)
  } catch (error) {
    // Without its original it would be a photo that is not there.
    summary.errors.push({ file: scanned.file.name, message: errorMessage(error) })
    await storage.deleteAssetsFor(job.projectId, record.id)
    return
  }
  out.batch.push(record)
  if (record.phash) job.knownHashes.add(record.phash)
  if (!record.unsupported) {
    summary.imported++
    summary.importedIds.push(record.id)
    return
  }
  summary.unsupported++
  if (record.isRaw) summary.rawCataloged++
}

/**
 * Deletes the files written for photos that did not make it into the project.
 * @param job - The import.
 * @param records - The photos.
 */
async function discard(job: ImportRun, records: ImageRecord[]): Promise<void> {
  for (const record of records) {
    await job.originals?.undo(record)
    await storage.deleteAssetsFor(job.projectId, record.id)
  }
}

/**
 * Runs one import.
 * @param queue - The files, in the order their photos are added.
 * @param job - The project, the limits and the callbacks.
 * @returns The summary, and whether the project was left (its remaining photos were dropped).
 */
export async function importInOrder(
  queue: ScannedFile[],
  job: ImportRun
): Promise<{ summary: ImportSummary; left: boolean }> {
  const { signal } = job
  const summary = emptyImportSummary()
  const total = queue.length
  const batch: ImageRecord[] = []
  let flushSize = 1
  /** The project is gone from the screen: whatever is not added yet is dropped, files included. */
  let left = false
  /** Adds the pending records to the project in one update. */
  const flush = () => {
    if (batch.length === 0) return
    markImport("flush")
    left ||= signal.reason === IMPORT_LEFT || !job.add([...batch])
    if (left) return
    batch.length = 0
    flushSize = Math.min(FLUSH_MAX, flushSize * 2)
  }
  const leaving = new Promise<null>(resolve =>
    signal.addEventListener("abort", () => signal.reason === IMPORT_LEFT && resolve(null))
  )

  const pending: Array<Promise<Processed>> = []
  /**
   * Starts the next file; a promise's index equals its file's index, so results are consumed in order.
   */
  const startNext = () => {
    const scanned = queue[pending.length]
    pending.push(
      job.process(scanned).then(
        record => ({ record }),
        error => ({ error })
      )
    )
  }

  let consumed = 0
  for (let i = 0; i < Math.min(job.concurrency, total); i++) startNext()
  while (consumed < total && !signal.aborted && !left) {
    const result = await Promise.race([pending[consumed], leaving])
    if (!result) break
    if (pending.length < total) startNext()
    const scanned = queue[consumed]
    consumed++
    if ("record" in result) await keepOrSkip(job, result.record, scanned, { summary, batch })
    else summary.errors.push({ file: scanned.file.name, message: errorMessage(result.error) })
    job.onProgress(consumed, scanned.file.name)
    if (batch.length >= flushSize) flush()
  }
  left ||= signal.reason === IMPORT_LEFT
  flush()
  summary.cancelled = consumed < total || left
  if (left) {
    const dropped = new Set(batch.map(r => r.id))
    summary.importedIds = summary.importedIds.filter(id => !dropped.has(id))
    summary.imported = summary.importedIds.length
  }
  // Photos that were never added: drop the files written for them. Someone leaving does not wait for that.
  const unused = Promise.all(pending.slice(consumed)).then(rest =>
    discard(job, [...batch, ...rest.flatMap(r => ("record" in r ? [r.record] : []))])
  )
  if (left) void unused.catch(() => undefined)
  else await unused
  markImport("end")
  return { summary, left }
}
