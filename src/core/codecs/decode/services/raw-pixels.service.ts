/** What goes into LibRaw and what comes out: the openable bytes, the camera's preview or pixels, the linear image. */

import type { LibRawInstance, RawPixels } from "@/core/codecs/decode/types"
import type { LibRawColorData, LinearImage } from "@/core/color/types"
import { isJpeg, needsExpansion } from "@/core/codecs/decode/helpers"
import { timedStage } from "@/core/helpers"
import { buildLibRawLinearLut, buildLinearImageAsync, parseRawColor } from "@/core/color/helpers"
import { runCodecJob } from "./codec-worker-client.service"
import { toLinearInWorker } from "./linear-worker-client.service"

/**
 * LibRaw's WASM runs on pthreads, which need a shared `WebAssembly.Memory`. Browsers refuse
 * that outside a cross-origin-isolated page (and some phones refuse it regardless), and the
 * worker then dies silently. Probed once, so such a browser goes straight to the fallback.
 */
let sharedMemoryOk: boolean | null = null
/**
 * Whether LibRaw can run here (shared WebAssembly memory and workers). Probed once.
 * @returns True when LibRaw can run.
 */
export function libRawSupported(): boolean {
  if (sharedMemoryOk === null) {
    try {
      new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true })
      sharedMemoryOk = typeof Worker !== "undefined"
    } catch {
      sharedMemoryOk = false
    }
  }
  return sharedMemoryOk
}

/** LibRaw 16-bit code → linear, built on first use. */
let linearLut: Float32Array | null = null

/**
 * Expands a DNG that LibRaw cannot unpack (JPEG XL, VC-5) in a codec worker. Runs inside the decode queue, outside
 * LibRaw's own timeout.
 * @param buffer - The RAW file's bytes; transferred to the worker when it needs expanding.
 * @param signal - Aborted when the decode is no longer wanted.
 * @returns The bytes LibRaw can open.
 */
export async function openableRaw(buffer: ArrayBuffer, signal?: AbortSignal): Promise<ArrayBuffer> {
  if (!needsExpansion(buffer)) return buffer
  const reply = await runCodecJob({ type: "expand-dng", buffer }, signal)
  if (reply.type !== "dng") throw new Error("The codec worker did not expand the DNG")
  return reply.buffer
}

/**
 * Copies the opened file's 16-bit pixels out of LibRaw (the queue slot is released as soon as this returns, so the
 * next file decodes in LibRaw's worker while this one is converted on the main thread).
 * @param raw - The opened LibRaw instance.
 * @param half - Half or full (AHD) size of a file opened for both; omit to take the size it was opened with.
 * @returns The packed 16-bit camera RGB and its size.
 */
export async function readPixels(raw: LibRawInstance, half?: boolean): Promise<RawPixels> {
  const img = await (half === undefined ? raw.imageData() : raw.runFn("develop", half, 3))
  if (img?.bits !== 16 || !(img.data instanceof Uint16Array))
    throw new Error("RAW decode produced no 16-bit image data")
  return { data: img.data, width: img.width, height: img.height, colors: img.colors }
}

/**
 * Turns LibRaw's pixels into a PV2 linear image in the linear worker (the pixel buffer is transferred, so `px.data` is
 * detached afterwards), or on the main thread, handing it back while it works, when there is no worker.
 * @param px - The pixels from {@link readPixels}.
 * @param meta - The file's full metadata (colour data is read from it).
 * @param maxDim - Longest output side (omit for full size).
 * @param signal - Aborted when the result is no longer needed.
 * @param fileName - The file's name (a newly supported format has its own baseline exposure).
 * @returns The linear image.
 */
export async function toLinear(
  px: RawPixels,
  meta: Record<string, unknown> | undefined,
  maxDim?: number,
  signal?: AbortSignal,
  fileName?: string
): Promise<LinearImage> {
  const color = parseRawColor(
    meta?.color_data as LibRawColorData | undefined,
    meta?.normalized_make,
    meta?.camera_model,
    fileName
  )
  const viaWorker = await toLinearInWorker(px, color, maxDim, signal)
  if (viaWorker) return viaWorker
  linearLut ??= buildLibRawLinearLut()
  return buildLinearImageAsync(px.data, px.width, px.height, px.colors, linearLut, color, maxDim)
}

/**
 * The camera's embedded JPEG, when the metadata announces a large one.
 * @param raw - The opened LibRaw instance.
 * @param fileName - The file's name, for the stage timings.
 * @returns The metadata, with the JPEG bytes when there are usable ones.
 */
export async function readImportPreview(raw: LibRawInstance, fileName: string) {
  const meta = (await timedStage(fileName, "raw:metadata", () => raw.metadata(true))) as
    Record<string, unknown> | undefined
  void timedStage(fileName, `raw:thumb=${meta?.thumb_format}/${meta?.thumb_width}x${meta?.thumb_height}`, () => 0)
  // Preferred when announced: the embedded JPEG. Ask only when the metadata says there is a large enough one:
  // e.g. an iPhone DNG's only "thumbnail" is a 512 px lossless-JPEG semantic mask, which libjpeg chews through
  // for minutes, logging "Corrupt JPEG data" tens of thousands of times.
  // Canon CR2 announces its 5184 × 3456 preview with format "unknown" (the format is only settled once the
  // thumbnail is unpacked), so "unknown" is asked too; the bytes are checked to be a JPEG below.
  const hasPreview =
    (meta?.thumb_format === "jpeg" || meta?.thumb_format === "unknown") &&
    Math.max(Number(meta.thumb_width ?? 0), Number(meta.thumb_height ?? 0)) >= 1024
  if (hasPreview)
    try {
      const thumb = await raw.thumbnailData()
      if (thumb?.format === "jpeg" && isJpeg(thumb.data)) return { meta, jpeg: thumb.data }
    } catch {
      /* the caller demosaics */
    }
  return { meta, jpeg: undefined }
}

/**
 * What an import takes from an opened file: the camera's embedded JPEG when there is a large one, else the half-size
 * demosaiced pixels.
 * @param raw - The opened LibRaw instance.
 * @param fileName - The file's name, for the stage timings.
 * @returns The metadata with the JPEG bytes or the pixels.
 */
export async function readImportSource(raw: LibRawInstance, fileName: string) {
  const { meta, jpeg } = await readImportPreview(raw, fileName)
  if (jpeg) return { meta, jpeg }
  return { meta, pixels: await timedStage(fileName, "raw:demosaic-half", () => readPixels(raw)) }
}
