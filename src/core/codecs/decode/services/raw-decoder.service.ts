/**
 * RAW decoding via libraw-wasm (TDD §7, Phase 3). The library runs LibRaw in
 * its own Web Worker; this module adds:
 *  - lazy loading (the ~3MB WASM is only fetched when a RAW file appears)
 *  - a serialized decode queue (RAW decode is CPU-bound; one at a time)
 *  - a fast import path using the embedded JPEG preview when available
 *  - metadata → ExifData mapping
 */

import type { ExifData } from "@/shared/entities/image-record"
import type { RawDecodeResult, LibRawModule, LibRawInstance } from "@/core/codecs/decode/types/raw-decoder.types"
import {
  IMPORT_TIMEOUT_MS,
  FULL_TIMEOUT_MS,
  LINEAR_DECODE_SETTINGS
} from "@/core/codecs/decode/constants/raw-decoder.constant"
import type { LibRawColorData, LinearImage } from "@/core/color/types/raw-color.types"
import { buildLibRawLinearLut } from "@/core/color/helpers/raw-transfer.helper"
import { parseRawColor } from "@/core/color/helpers/raw-color.helper"
import { buildLinearImage, linearToDisplayRgba, rawToDisplayRgba } from "@/core/color/helpers/linear-image.helper"

let modulePromise: Promise<LibRawModule> | null = null
let queue: Promise<unknown> = Promise.resolve()
/** LibRaw 16-bit code → linear, built on first use. */
let linearLut: Float32Array | null = null

/**
 * Loads libraw-wasm once, on first use.
 * @returns The module.
 */
function loadModule(): Promise<LibRawModule> {
  if (!modulePromise) {
    modulePromise = import("libraw-wasm")
  }
  return modulePromise
}

/**
 * Serializes decode jobs so only one LibRaw worker crunches at a time.
 * @param job - The decode to run.
 * @returns The job's result.
 */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job)
  queue = run.catch(() => undefined)
  return run
}

/**
 * Degrees, minutes and seconds to signed decimal degrees.
 * @param dms - Degrees, minutes, seconds.
 * @param ref - Hemisphere: N/S/E/W.
 * @returns Decimal degrees, or undefined when invalid.
 */
function gpsToDecimal(
  dms: [number, number, number] | undefined,
  ref: string | null | undefined
): number | undefined {
  if (!dms) return undefined
  const [d, m, s] = dms
  if (![d, m, s].every(n => Number.isFinite(n))) return undefined
  const dec = d + m / 60 + s / 3600
  return ref === "S" || ref === "W" ? -dec : dec
}

/**
 * Maps LibRaw metadata to LUMEN's EXIF shape.
 * @param meta - LibRaw's metadata.
 * @returns The EXIF data.
 */
function mapMetadata(meta: Record<string, unknown> | undefined): ExifData {
  if (!meta) return {}
  const m = meta as {
    camera_make?: string
    camera_model?: string
    iso_speed?: number
    shutter?: number
    aperture?: number
    focal_len?: number
    timestamp?: Date | number
    flip?: number
    lens?: { Lens?: string }
    gps_data?: {
      latitude: [number, number, number]
      longitude: [number, number, number]
      latref: string | null
      longref: string | null
      gpsparsed: boolean
    }
  }
  const make = m.camera_make?.trim()
  const model = m.camera_model?.trim()
  const camera = model && make && !model.startsWith(make) ? `${make} ${model}` : (model ?? make)

  let dateTime: string | undefined
  if (m.timestamp) {
    const d = m.timestamp instanceof Date ? m.timestamp : new Date(Number(m.timestamp) * 1000)
    if (!Number.isNaN(d.getTime()) && d.getTime() > 0) dateTime = d.toISOString()
  }

  const lat = m.gps_data?.gpsparsed ? gpsToDecimal(m.gps_data.latitude, m.gps_data.latref) : undefined
  const lng = m.gps_data?.gpsparsed ? gpsToDecimal(m.gps_data.longitude, m.gps_data.longref) : undefined

  return {
    camera,
    lens: m.lens?.Lens || undefined,
    iso: m.iso_speed && m.iso_speed > 0 ? Math.round(m.iso_speed) : undefined,
    shutter: m.shutter && m.shutter > 0 ? m.shutter : undefined,
    aperture: m.aperture && m.aperture > 0 ? m.aperture : undefined,
    focalLength: m.focal_len && m.focal_len > 0 ? m.focal_len : undefined,
    dateTime,
    orientation: typeof m.flip === "number" ? m.flip : undefined,
    gps: lat !== undefined && lng !== undefined ? { lat, lng } : undefined
  }
}

/**
 * Reads the opened file's pixels as a PV2 linear image (LibRaw opened with {@link LINEAR_DECODE_SETTINGS}).
 * @param raw - The opened LibRaw instance.
 * @param meta - Its full metadata (colour data is read from it).
 * @param maxDim - Longest output side (omit for full size).
 * @returns The linear image.
 */
async function readLinear(
  raw: LibRawInstance,
  meta: Record<string, unknown> | undefined,
  maxDim?: number
): Promise<LinearImage> {
  const img = await raw.imageData()
  if (!img || img.bits !== 16 || !(img.data instanceof Uint16Array))
    throw new Error("RAW decode produced no 16-bit image data")
  linearLut ??= buildLibRawLinearLut()
  const color = parseRawColor(meta?.color_data as LibRawColorData | undefined)
  return buildLinearImage(img.data, img.width, img.height, img.colors, linearLut, color, maxDim)
}

/**
 * The as-shot display rendering of a linear image, as a bitmap for 8-bit consumers.
 * @param linear - The linear image.
 * @returns The bitmap.
 */
function displayBitmap(linear: LinearImage): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(linearToDisplayRgba(linear), linear.width, linear.height))
}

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
function libRawSupported(): boolean {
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

/**
 * Runs `fn` against a fresh LibRaw worker, never hanging: libraw-wasm's wrapper has no
 * worker error handler, so a worker that crashes (out of memory on a phone, a refused
 * shared memory) would leave its promise pending forever and freeze the import. A worker
 * error or the timeout rejects instead, and the caller falls back.
 * @param buffer - The RAW file's bytes.
 * @param settings - LibRaw open settings.
 * @param timeoutMs - How long to wait before giving up.
 * @param fn - The work to do with the opened file.
 * @returns The result of `fn`.
 */
async function withInstance<T>(
  buffer: ArrayBuffer,
  settings: Record<string, unknown>,
  timeoutMs: number,
  fn: (raw: LibRawInstance) => Promise<T>
): Promise<T> {
  if (!libRawSupported()) throw new Error("LibRaw needs shared WebAssembly memory, which this browser refuses")
  const mod = await loadModule()
  const raw = new mod.default()
  const worker = (raw as unknown as { worker?: Worker }).worker
  let timer: ReturnType<typeof setTimeout> | undefined
  const failed = new Promise<never>((_, reject) => {
    worker?.addEventListener("error", e =>
      reject(new Error(`LibRaw worker crashed: ${e.message || "unknown error"}`))
    )
    worker?.addEventListener("messageerror", () => reject(new Error("LibRaw worker could not read a message")))
    timer = setTimeout(() => reject(new Error(`LibRaw gave no result within ${timeoutMs / 1000}s`)), timeoutMs)
  })
  try {
    return await Promise.race([
      (async () => {
        await raw.open(new Uint8Array(buffer), settings)
        return fn(raw)
      })(),
      failed
    ])
  } finally {
    clearTimeout(timer)
    raw.dispose()
  }
}

/**
 * Fast decode for import: embedded JPEG preview when it is large enough,
 * otherwise a half-size demosaic. Returns full sensor dimensions in metadata.
 * @param file - The RAW file.
 * @returns The preview bitmap, full sensor size and EXIF.
 */
export function decodeRawForImport(file: File): Promise<RawDecodeResult> {
  return enqueue(async () => {
    const buffer = await file.arrayBuffer()
    return withInstance(buffer, { ...LINEAR_DECODE_SETTINGS, halfSize: true }, IMPORT_TIMEOUT_MS, async raw => {
      const meta = (await raw.metadata(true)) as Record<string, unknown> | undefined
      const exif = mapMetadata(meta)
      const fullWidth = Number(meta?.width ?? 0)
      const fullHeight = Number(meta?.height ?? 0)

      // Preferred: embedded JPEG preview (fast, full color pipeline already applied). Ask only when the metadata
      // says there is a large enough JPEG: e.g. an iPhone DNG's only "thumbnail" is a 512 px lossless-JPEG
      // semantic mask, which libjpeg chews through for minutes, logging "Corrupt JPEG data" tens of thousands of times.
      const hasPreview =
        meta?.thumb_format === "jpeg" &&
        Math.max(Number(meta.thumb_width ?? 0), Number(meta.thumb_height ?? 0)) >= 1024
      if (hasPreview)
        try {
          const thumb = await raw.thumbnailData()
          if (thumb && thumb.format === "jpeg" && thumb.data.length > 0) {
            const blob = new Blob([thumb.data as BufferSource], { type: "image/jpeg" })
            const bitmap = await createImageBitmap(blob)
            if (Math.max(bitmap.width, bitmap.height) >= 1024) {
              const rawColor = parseRawColor(meta?.color_data as LibRawColorData | undefined)
              return { bitmap, fullWidth, fullHeight, exif, fromEmbeddedPreview: true, rawColor }
            }
            bitmap.close()
          }
        } catch {
          /* fall through to demosaic */
        }

      // Import only needs thumbnails: render the display pixels directly, no linear image (ADR-0022).
      const img = await raw.imageData()
      if (!img || img.bits !== 16 || !(img.data instanceof Uint16Array))
        throw new Error("RAW decode produced no 16-bit image data")
      linearLut ??= buildLibRawLinearLut()
      const rawColor = parseRawColor(meta?.color_data as LibRawColorData | undefined)
      const rgba = rawToDisplayRgba(img.data, img.width, img.height, img.colors, linearLut, rawColor)
      const bitmap = await createImageBitmap(new ImageData(rgba, img.width, img.height))
      return {
        bitmap,
        fullWidth: fullWidth || img.width * 2,
        fullHeight: fullHeight || img.height * 2,
        exif,
        fromEmbeddedPreview: false,
        rawColor
      }
    })
  })
}

/**
 * Full demosaic for Develop/Export (PV2: linear camera RGB, as-shot WB, AHD quality), optionally area-averaged
 * down to `maxDim` in linear light.
 * @param file - The RAW file.
 * @param maxDim - Longest side of the result (omit for full resolution).
 * @returns The linear image, its as-shot display bitmap, the sensor size and EXIF.
 */
export function decodeRawFull(file: File, maxDim?: number): Promise<RawDecodeResult> {
  return enqueue(async () => {
    const buffer = await file.arrayBuffer()
    return withInstance(buffer, { ...LINEAR_DECODE_SETTINGS, userQual: 3 }, FULL_TIMEOUT_MS, async raw => {
      const meta = (await raw.metadata(true)) as Record<string, unknown> | undefined
      const exif = mapMetadata(meta)
      const fullWidth = Number(meta?.width ?? 0)
      const fullHeight = Number(meta?.height ?? 0)
      const linear = await readLinear(raw, meta, maxDim)
      const bitmap = await displayBitmap(linear)
      return {
        bitmap,
        fullWidth: fullWidth || linear.width,
        fullHeight: fullHeight || linear.height,
        exif,
        fromEmbeddedPreview: false,
        linear,
        rawColor: linear.color
      }
    })
  })
}
