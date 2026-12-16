/** What comes out of an opened LibRaw file: the camera's preview or 16-bit pixels, and their PV2 linear image. */

import type { LibRawInstance, RawPixels } from "@/core/codecs/decode/types"
import type { LibRawColorData, LinearImage } from "@/core/color/types"
import { isJpeg } from "@/core/codecs/decode/helpers"
import { timedStage } from "@/core/helpers"
import { buildLibRawLinearLut, buildLinearImageAsync, parseRawColor } from "@/core/color/helpers"
import { toLinearInWorker } from "./linear-worker-client.service"

/** LibRaw 16-bit code → linear, built on first use. */
let linearLut: Float32Array | null = null

/**
 * Copies the opened file's 16-bit pixels out of LibRaw (the queue slot is released as soon as this returns, so the
 * next file decodes in LibRaw's worker while this one is converted on the main thread).
 * @param raw - The opened LibRaw instance.
 * @returns The packed 16-bit camera RGB and its size.
 */
export async function readPixels(raw: LibRawInstance): Promise<RawPixels> {
  const img = await raw.imageData()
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
 * @returns The linear image.
 */
export async function toLinear(
  px: RawPixels,
  meta: Record<string, unknown> | undefined,
  maxDim?: number,
  signal?: AbortSignal
): Promise<LinearImage> {
  const color = parseRawColor(meta?.color_data as LibRawColorData | undefined, meta?.normalized_make)
  const viaWorker = await toLinearInWorker(px, color, maxDim, signal)
  if (viaWorker) return viaWorker
  linearLut ??= buildLibRawLinearLut()
  return buildLinearImageAsync(px.data, px.width, px.height, px.colors, linearLut, color, maxDim)
}

/**
 * What an import takes from an opened file: the camera's embedded JPEG when the metadata announces a large one, else
 * the half-size demosaiced pixels.
 * @param raw - The opened LibRaw instance.
 * @param fileName - The file's name, for the stage timings.
 * @returns The metadata with the JPEG bytes or the pixels.
 */
export async function readImportSource(raw: LibRawInstance, fileName: string) {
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
      /* fall through to demosaic */
    }
  return { meta, pixels: await timedStage(fileName, "raw:demosaic-half", () => readPixels(raw)) }
}
