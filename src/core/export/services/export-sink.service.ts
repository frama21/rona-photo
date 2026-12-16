/** Where an exported file goes: the user's folder, OPFS scratch space, or bounded memory. */

import { EXPORT_OUT_DIR } from "@/core/storage/constants"
import { memorySink, opfsFileSink, writableSink } from "@/core/storage/services"
import type { PhotoExportJob } from "@/core/export/types"
import type { ByteSink } from "@/core/codecs/encode/types"

/**
 * Opens where the file goes: a file in the user's folder, or OPFS (falling back to a bounded memory sink).
 * @param job - The photo.
 * @param type - MIME type.
 * @param memoryLimit - Limit for the memory fallback.
 * @returns The sink.
 */
export async function openSink(job: PhotoExportJob, type: string, memoryLimit: number): Promise<ByteSink> {
  if (job.target.kind === "handle") {
    const handle = job.target.handle
    return writableSink(await handle.createWritable(), () => handle.getFile())
  }
  try {
    const root = await navigator.storage.getDirectory()
    const out = await root.getDirectoryHandle(EXPORT_OUT_DIR, { create: true })
    const dir = await out.getDirectoryHandle(job.jobId, { create: true })
    const sink = await opfsFileSink(dir, job.target.fileName, type)
    if (sink) return sink
  } catch {
    // No OPFS here: bounded memory below.
  }
  return memorySink(memoryLimit, type)
}
