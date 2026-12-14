/**
 * RAW decoding via RONA's build of libraw-wasm (vendor/libraw, scripts/build-libraw-wasm.sh; TDD §7, ADR-0026). It runs LibRaw in
 * its own Web Worker; this module adds:
 *  - lazy loading (the ~3MB WASM is only fetched when a RAW file appears)
 *  - a serialized decode queue (RAW decode is CPU-bound; one at a time)
 *  - a fast import path using the embedded JPEG preview when available
 *  - metadata → ExifData mapping
 */

import type { ExifData } from "@/shared/entities/image-record"
import type {
  DecodeOptions,
  LibRawInstance,
  LibRawModule,
  RawDecodeResult,
  RawPixels
} from "@/core/codecs/decode/types"
import { FULL_TIMEOUT_MS, IMPORT_TIMEOUT_MS, LINEAR_DECODE_SETTINGS } from "@/core/codecs/decode/constants"
import type { LibRawColorData, LinearImage, RawColor } from "@/core/color/types"
import { buildLibRawLinearLut, buildLinearImageAsync, parseRawColor } from "@/core/color/helpers"
import { fitBitmap } from "@/core/codecs/decode/helpers/fit-bitmap.helpers"
import { toLinearInWorker } from "@/core/codecs/decode/services/linear-worker-client.service"
import { enqueueDecode } from "@/core/codecs/decode/services/decode-queue.service"
import { timedStage } from "@/core/helpers"
import { renderDisplayBitmap } from "@/core/render/services/display-render.service"

let modulePromise: Promise<LibRawModule> | null = null
/** LibRaw 16-bit code → linear, built on first use. */
let linearLut: Float32Array | null = null

/**
 * Loads libraw-wasm once, on first use.
 * @returns The module.
 */
function loadModule(): Promise<LibRawModule> {
  modulePromise ??= import("@/core/codecs/decode/vendor/libraw/index.js")
  return modulePromise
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
 * A LibRaw number when it is set and positive.
 * @param v - The value.
 * @returns The value, or undefined for missing / zero / negative.
 */
function positive(v: number | undefined): number | undefined {
  return v && v > 0 ? v : undefined
}

/**
 * LibRaw's timestamp (a Date or Unix seconds) as an ISO string.
 * @param t - The timestamp.
 * @returns The ISO string, or undefined when missing or invalid.
 */
function timestampToIso(t: Date | number | undefined): string | undefined {
  if (!t) return undefined
  const d = t instanceof Date ? t : new Date(Number(t) * 1000)
  return !Number.isNaN(d.getTime()) && d.getTime() > 0 ? d.toISOString() : undefined
}

/**
 * Maps LibRaw metadata to RONA's EXIF shape.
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

  const dateTime = timestampToIso(m.timestamp)

  const lat = m.gps_data?.gpsparsed ? gpsToDecimal(m.gps_data.latitude, m.gps_data.latref) : undefined
  const lng = m.gps_data?.gpsparsed ? gpsToDecimal(m.gps_data.longitude, m.gps_data.longref) : undefined

  return {
    camera,
    lens: m.lens?.Lens || undefined,
    iso: positive(m.iso_speed) === undefined ? undefined : Math.round(m.iso_speed as number),
    shutter: positive(m.shutter),
    aperture: positive(m.aperture),
    focalLength: positive(m.focal_len),
    dateTime,
    orientation: typeof m.flip === "number" ? m.flip : undefined,
    gps: lat !== undefined && lng !== undefined ? { lat, lng } : undefined
  }
}

/**
 * Copies the opened file's 16-bit pixels out of LibRaw (the queue slot is released as soon as this returns, so the
 * next file decodes in LibRaw's worker while this one is converted on the main thread).
 * @param raw - The opened LibRaw instance.
 * @returns The packed 16-bit camera RGB and its size.
 */
async function readPixels(raw: LibRawInstance): Promise<RawPixels> {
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
async function toLinear(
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
 * @param signal - Aborted when the decode is no longer wanted.
 * @returns The result of `fn`.
 */
async function withInstance<T>(
  buffer: ArrayBuffer,
  settings: Record<string, unknown>,
  timeoutMs: number,
  fn: (raw: LibRawInstance) => Promise<T>,
  signal?: AbortSignal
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
    // Superseded while running: give up at once (the worker is disposed below) so the next decode can start.
    signal?.addEventListener("abort", () => reject(new DOMException("The decode was superseded", "AbortError")), {
      once: true
    })
  })
  try {
    return await Promise.race([
      (async () => {
        await timedStage("", "raw:open", () => raw.open(new Uint8Array(buffer), settings))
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
 * Whether bytes start with a JPEG start-of-image marker.
 * @param data - The bytes.
 * @returns True for a JPEG.
 */
function isJpeg(data: Uint8Array): boolean {
  return data.length > 4 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
}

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
    return withInstance(
      buffer,
      { ...LINEAR_DECODE_SETTINGS, halfSize: true },
      IMPORT_TIMEOUT_MS,
      async raw => {
        const meta = (await timedStage(file.name, "raw:metadata", () => raw.metadata(true))) as
          Record<string, unknown> | undefined
        void timedStage(
          file.name,
          `raw:thumb=${meta?.thumb_format}/${meta?.thumb_width}x${meta?.thumb_height}`,
          () => 0
        )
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
        return { meta, pixels: await timedStage(file.name, "raw:demosaic-half", () => readPixels(raw)) }
      },
      abort
    )
  })
  const { meta } = got
  const exif = mapMetadata(meta)
  const fullWidth = Number(meta?.width ?? 0)
  const fullHeight = Number(meta?.height ?? 0)
  const rawColor = parseRawColor(meta?.color_data as LibRawColorData | undefined, meta?.normalized_make)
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
  const linear = await timedStage(file.name, "raw:to-linear", () => toLinear(px, meta, maxDim))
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
    const buffer = await timedStage(file.name, "raw-full:read-file", () => file.arrayBuffer())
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
    toLinear(pixels, meta, maxDim, opts.signal)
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
 * whatever view-only preview it has.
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
    const buffer = await timedStage(file.name, "raw-half:read-file", () => file.arrayBuffer())
    return withInstance(
      buffer,
      { ...LINEAR_DECODE_SETTINGS, halfSize: true },
      IMPORT_TIMEOUT_MS,
      async raw => ({
        meta: (await timedStage(file.name, "raw-half:metadata", () => raw.metadata(true))) as
          Record<string, unknown> | undefined,
        pixels: await timedStage(file.name, "raw-half:demosaic", () => readPixels(raw))
      }),
      abort
    )
  }, opts)
  const linear = await timedStage(file.name, "raw-half:to-linear", () =>
    toLinear(pixels, meta, maxDim, opts.signal)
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
    const buffer = await file.arrayBuffer()
    return withInstance(
      buffer,
      { ...LINEAR_DECODE_SETTINGS, userQual: 3 },
      FULL_TIMEOUT_MS,
      async raw => {
        const meta = (await raw.metadata(true)) as Record<string, unknown> | undefined
        const info = await raw.runFn("process")
        if (info?.bits !== 16 || (info.colors !== 3 && info.colors !== 1))
          throw new Error("RAW decode produced no 16-bit image data")
        const color = parseRawColor(meta?.color_data as LibRawColorData | undefined, meta?.normalized_make)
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
