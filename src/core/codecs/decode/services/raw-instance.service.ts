/**
 * LibRaw's workers: one per opened file, closed after its decode. The file opened for a photo's half-size decode stays
 * open for the full decode that follows, which then neither reads, expands nor unpacks it again.
 */

import type { LibRawInstance, LibRawModule, ParkedRaw, RawPixels } from "@/core/codecs/decode/types"
import { FULL_TIMEOUT_MS, PARKED_RAW_MS } from "@/core/codecs/decode/constants"
import { timedStage } from "@/core/helpers"
import { libRawSupported, readPixels } from "./raw-pixels.service"

let modulePromise: Promise<LibRawModule> | null = null

/**
 * Loads libraw-wasm once, on first use.
 * @returns The module.
 */
function loadModule(): Promise<LibRawModule> {
  modulePromise ??= import("@/core/codecs/decode/vendor/libraw/index.js")
  return modulePromise
}

/** The one opened file waiting for its full decode. */
let parked: ParkedRaw | null = null

/**
 * Keeps an opened file for its photo's full decode, for a short while.
 * @param photoId - The photo.
 * @param raw - The opened LibRaw instance; {@link withInstance} then leaves it open.
 * @param meta - The file's metadata, read before any processing.
 */
export function parkRaw(photoId: string, raw: LibRawInstance, meta: ParkedRaw["meta"]): void {
  parked = { photoId, raw, meta, timer: setTimeout(() => takeParked(), PARKED_RAW_MS) }
}

/**
 * Takes the kept file out; one that belongs to another photo is closed.
 * @param photoId - The photo about to be decoded.
 * @returns The kept file when it is this photo's.
 */
function takeParked(photoId?: string): ParkedRaw | undefined {
  const kept = parked
  parked = null
  if (!kept) return undefined
  clearTimeout(kept.timer)
  if (kept.photoId === photoId) return kept
  kept.raw.dispose()
  return undefined
}

/**
 * Runs `fn` against a LibRaw worker, never hanging: libraw-wasm's wrapper has no
 * worker error handler, so a worker that crashes (out of memory on a phone, a refused
 * shared memory) would leave its promise pending forever and freeze the import. A worker
 * error or the timeout rejects instead, and the caller falls back. The instance is closed afterwards unless `fn`
 * parked it.
 * @param raw - The instance.
 * @param timeoutMs - How long to wait before giving up.
 * @param fn - The work to do.
 * @param signal - Aborted when the decode is no longer wanted.
 * @returns The result of `fn`.
 */
async function guarded<T>(
  raw: LibRawInstance,
  timeoutMs: number,
  fn: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  const worker = (raw as unknown as { worker?: Worker }).worker
  let timer: ReturnType<typeof setTimeout> | undefined
  const failed = new Promise<never>((_, reject) => {
    worker?.addEventListener("error", e =>
      reject(new Error(`LibRaw worker crashed: ${e.message || "unknown error"}`))
    )
    worker?.addEventListener("messageerror", () => reject(new Error("LibRaw worker could not read a message")))
    timer = setTimeout(() => reject(new Error(`LibRaw gave no result within ${timeoutMs / 1000}s`)), timeoutMs)
    // Superseded while running: give up at once (the worker is disposed below) so the next decode can start.
    signal?.addEventListener("abort", () => reject(new DOMException("The decode was superseded", "AbortError")), {
      once: true
    })
  })
  try {
    return await Promise.race([fn(), failed])
  } finally {
    clearTimeout(timer)
    if (parked?.raw !== raw) raw.dispose()
  }
}

/**
 * Opens a file in a fresh LibRaw worker and runs `fn` against it, with the guarantees of {@link guarded}. A file kept
 * from an earlier decode is closed first: only one is in memory at a time.
 * @param buffer - The RAW file's bytes.
 * @param settings - LibRaw open settings.
 * @param timeoutMs - How long to wait before giving up.
 * @param fn - The work to do with the opened file.
 * @param signal - Aborted when the decode is no longer wanted.
 * @returns The result of `fn`.
 */
export async function withInstance<T>(
  buffer: ArrayBuffer,
  settings: Record<string, unknown>,
  timeoutMs: number,
  fn: (raw: LibRawInstance) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  takeParked()
  if (!libRawSupported()) throw new Error("LibRaw needs shared WebAssembly memory, which this browser refuses")
  const mod = await loadModule()
  const raw = new mod.default()
  /**
   * Opens the file and works on it.
   * @returns The result of `fn`.
   */
  const work = async () => {
    await timedStage("", "raw:open", () => raw.open(new Uint8Array(buffer), settings))
    return fn(raw)
  }
  return guarded(raw, timeoutMs, work, signal)
}

/**
 * The full decode of a photo whose file is still open from its half-size decode.
 * @param photoId - The photo.
 * @param fileName - The file's name, for the stage timings.
 * @param signal - Aborted when the decode is no longer wanted.
 * @returns The metadata and pixels, or undefined when the file has to be opened (none kept, or it failed).
 */
export async function decodeParked(
  photoId: string | undefined,
  fileName: string,
  signal?: AbortSignal
): Promise<{ meta: ParkedRaw["meta"]; pixels: RawPixels } | undefined> {
  const kept = takeParked(photoId)
  if (!kept) return undefined
  /**
   * Demosaics the file already unpacked.
   * @returns The full-size pixels.
   */
  const work = () => timedStage(fileName, "raw-full:demosaic-ahd", () => readPixels(kept.raw, false))
  try {
    return { meta: kept.meta, pixels: await guarded(kept.raw, FULL_TIMEOUT_MS, work, signal) }
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err
    return undefined
  }
}
