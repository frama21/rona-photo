/**
 * RAW decoding via RONA's build of libraw-wasm (vendor/libraw, scripts/build-libraw-wasm.sh; TDD §7, ADR-0026). It runs
 * LibRaw in its own Web Worker; this module adds:
 *  - lazy loading (the ~3MB WASM is only fetched when a RAW file appears) and one open file for a photo's half-size and
 *    full decode (raw-instance.service)
 *  - a serialized decode queue (RAW decode is CPU-bound; one at a time) and a fast import path using the embedded JPEG preview when available
 */

import type { ExifData } from "@/core/entities/image-record"
import type { DecodeOptions, LibRawInstance, RawDecodeResult, RawPixels } from "@/core/codecs/decode/types"
import { FULL_TIMEOUT_MS, IMPORT_TIMEOUT_MS, LINEAR_DECODE_SETTINGS } from "@/core/codecs/decode/constants"
import type { LibRawColorData, LinearImage, RawColor } from "@/core/color/types"
import { parseRawColor } from "@/core/color/helpers"
import { fitBitmap, mapMetadata, needsExpansion } from "@/core/codecs/decode/helpers"
import { enqueueDecode } from "./decode-queue.service"
import { decodeParked, parkRaw, withInstance } from "./raw-instance.service"
import {
  libRawSupported,
  openableRaw,
  readImportPreview,
  readImportSource,
  readPixels,
  toLinear
} from "./raw-pixels.service"
import { timedStage } from "@/core/helpers"
import { renderDisplayBitmap } from "@/core/render/services/display-render.service"

/**
 * Fast decode for import: embedded JPEG preview when the metadata announces a large one, otherwise a half-size
 * demosaic rendered through the PV2 pipeline at `maxDim`. Returns full sensor dimensions in metadata.
 * @param file - The RAW file.
 * @param maxDim - Longest side of the rendered preview (the largest thumbnail/preview asset needed).
 * @returns The preview bitmap, full sensor size and EXIF.
 */
export async function decodeRawForImport(file: File, maxDim?: number): Promise<RawDecodeResult> {
  const got = await enqueueDecode(async abort => {
    const buffer = await timedStage(file.name, "raw:read-file", () => file.arrayBuffer())
    let bytes = buffer
    /**
     * Opens one copy of the file with the import's settings.
     * @param input - The bytes, transferred to LibRaw's worker.
     * @param read - What to take from it.
     * @returns The result of `read`.
     */
    const open = <T>(input: ArrayBuffer, read: (raw: LibRawInstance) => Promise<T>) =>
      withInstance(input, { ...LINEAR_DECODE_SETTINGS, halfSize: true }, IMPORT_TIMEOUT_MS, read, abort)
    if (needsExpansion(buffer)) {
      // LibRaw reads the camera's JPEG from the original; expand only when there is none to use.
      const preview = await open(buffer, raw => readImportPreview(raw, file.name))
      if (preview.jpeg) return preview
      // Read again: opening transferred the first copy to LibRaw's worker.
      bytes = await openableRaw(await file.arrayBuffer(), abort)
    }
    return open(bytes, raw => readImportSource(raw, file.name))
  })
  const { meta } = got
  const exif = mapMetadata(meta)
  const fullWidth = Number(meta?.width ?? 0)
  const fullHeight = Number(meta?.height ?? 0)
  const rawColor = parseRawColor(
    meta?.color_data as LibRawColorData | undefined,
    meta?.normalized_make,
    meta?.camera_model,
    file.name
  )
  if ("jpeg" in got && got.jpeg) {
    const full = await createImageBitmap(new Blob([got.jpeg as BufferSource], { type: "image/jpeg" }))
    if (Math.max(full.width, full.height) < 1024) {
      full.close()
      throw new Error("RAW embedded preview too small")
    }
    // Scaled off the main thread by the browser: drawing a 5184 × 3456 bitmap down on a canvas is a long task.
    const bitmap = await fitBitmap(full, maxDim)
    return { bitmap, fullWidth, fullHeight, exif, fromEmbeddedPreview: true, rawColor }
  }
  const px = (got as { pixels: RawPixels }).pixels
  // Import only needs thumbnails: area-average to the preview size in linear light, then render (ADR-0022/0024).
  const linear = await timedStage(file.name, "raw:to-linear", () =>
    toLinear(px, meta, maxDim, undefined, file.name)
  )
  const bitmap = await timedStage(file.name, "raw:display-render", () => renderDisplayBitmap(linear))
  return {
    bitmap,
    fullWidth: fullWidth || px.width * 2,
    fullHeight: fullHeight || px.height * 2,
    exif,
    fromEmbeddedPreview: false,
    rawColor
  }
}

/**
 * Full demosaic for Develop/Export (PV2: linear camera RGB, as-shot WB, AHD quality), optionally area-averaged
 * down to `maxDim` in linear light.
 * @param file - The RAW file.
 * @param maxDim - Longest side of the result (omit for full resolution).
 * @param opts - A signal aborted when the result is no longer needed (a queued decode is dropped, a running one
 * stopped) and the decode's priority (background decodes yield to foreground ones).
 * @returns The linear image, its as-shot display bitmap, the sensor size and EXIF.
 */
export async function decodeRawFull(
  file: File,
  maxDim?: number,
  opts: DecodeOptions = {}
): Promise<RawDecodeResult> {
  const { meta, pixels } = await enqueueDecode(async abort => {
    const kept = await decodeParked(opts.photoId, file.name, abort)
    if (kept) return kept
    const read = await timedStage(file.name, "raw-full:read-file", () => file.arrayBuffer())
    const buffer = await openableRaw(read, abort)
    return withInstance(
      buffer,
      { ...LINEAR_DECODE_SETTINGS, userQual: 3 },
      FULL_TIMEOUT_MS,
      async raw => ({
        meta: (await timedStage(file.name, "raw-full:metadata", () => raw.metadata(true))) as
          Record<string, unknown> | undefined,
        pixels: await timedStage(file.name, "raw-full:demosaic-ahd", () => readPixels(raw))
      }),
      abort
    )
  }, opts)
  const linear = await timedStage(file.name, "raw-full:to-linear", () =>
    toLinear(pixels, meta, maxDim, opts.signal, file.name)
  )
  const bitmap = await timedStage(file.name, "raw-full:display-render", () => renderDisplayBitmap(linear))
  return {
    bitmap,
    fullWidth: Number(meta?.width ?? 0) || linear.width,
    fullHeight: Number(meta?.height ?? 0) || linear.height,
    exif: mapMetadata(meta),
    fromEmbeddedPreview: false,
    linear,
    rawColor: linear.color
  }
}

/**
 * Half-size demosaic as an interim editable source while the AHD decode runs: linear, no display render, no
 * embedded-JPEG shortcut. The final source stays {@link decodeRawFull}. Rejects when LibRaw fails; the caller keeps
 * whatever view-only preview it has. With a photo id the file stays open for that photo's full decode.
 * @param file - The RAW file.
 * @param maxDim - Longest side of the result.
 * @param opts - A signal aborted when the result is no longer needed and the decode's priority.
 * @returns The linear image and the sensor size.
 */
export async function decodeRawHalfLinear(
  file: File,
  maxDim: number,
  opts: DecodeOptions = {}
): Promise<{ linear: LinearImage; fullWidth: number; fullHeight: number }> {
  const { meta, pixels } = await enqueueDecode(async abort => {
    const read = await timedStage(file.name, "raw-half:read-file", () => file.arrayBuffer())
    const buffer = await openableRaw(read, abort)
    return withInstance(
      buffer,
      { ...LINEAR_DECODE_SETTINGS, userQual: 3 }, // full size: `develop` halves it, and the full decode reuses it
      IMPORT_TIMEOUT_MS,
      async raw => {
        const meta = (await timedStage(file.name, "raw-half:metadata", () => raw.metadata(true))) as
          Record<string, unknown> | undefined
        const pixels = await timedStage(file.name, "raw-half:demosaic", () => readPixels(raw, true))
        if (opts.photoId) parkRaw(opts.photoId, raw, meta)
        return { meta, pixels }
      },
      abort
    )
  }, opts)
  const linear = await timedStage(file.name, "raw-half:to-linear", () =>
    toLinear(pixels, meta, maxDim, opts.signal, file.name)
  )
  return {
    linear,
    fullWidth: Number(meta?.width ?? 0) || pixels.width * 2,
    fullHeight: Number(meta?.height ?? 0) || pixels.height * 2
  }
}

/**
 * Full demosaic for the tiled export (ADR-0026), streamed: LibRaw keeps the demosaiced image inside its own worker and
 * hands it over 1024-row strips at a time (16-bit camera RGB, the same values `imageData()` returns), so neither the
 * full 16-bit output nor a linear image is ever built. The LibRaw worker is terminated when the last strip is out
 * (its WASM heap never shrinks).
 * @param file - The RAW file.
 * @param onStart - Called once with the oriented size, colour and EXIF before the first strip.
 * @param onStrip - Called with each strip in order: its first row and its pixels (`colors` values per pixel).
 * @param stripRows - Rows per strip.
 */
export async function decodeRawStrips(
  file: File,
  onStart: (info: {
    width: number
    height: number
    colors: number
    color: RawColor
    exif: ExifData
  }) => Promise<void>,
  onStrip: (row0: number, rows: number, data: Uint16Array) => Promise<void>,
  stripRows: number
): Promise<void> {
  await enqueueDecode(async abort => {
    const buffer = await openableRaw(await file.arrayBuffer(), abort)
    return withInstance(
      buffer,
      { ...LINEAR_DECODE_SETTINGS, userQual: 3 },
      FULL_TIMEOUT_MS,
      async raw => {
        const meta = (await raw.metadata(true)) as Record<string, unknown> | undefined
        const info = await raw.runFn("process")
        if (info?.bits !== 16 || (info.colors !== 3 && info.colors !== 1))
          throw new Error("RAW decode produced no 16-bit image data")
        const color = parseRawColor(
          meta?.color_data as LibRawColorData | undefined,
          meta?.normalized_make,
          meta?.camera_model,
          file.name
        )
        await onStart({
          width: info.width,
          height: info.height,
          colors: info.colors,
          color,
          exif: mapMetadata(meta)
        })
        for (let row0 = 0; row0 < info.height; row0 += stripRows) {
          const strip = await raw.runFn("imageRows", row0, stripRows)
          if (!strip) throw new Error("RAW decode stopped before the last row")
          await onStrip(strip.row0, strip.rows, strip.data)
        }
      },
      abort
    )
  })
}

/**
 * Whether LibRaw can run in this context (shared WebAssembly memory and workers).
 * @returns True when a full RAW decode is possible here.
 */
export function canDecodeRaw(): boolean {
  return libRawSupported()
}
