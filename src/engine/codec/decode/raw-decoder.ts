/**
 * RAW decoding via libraw-wasm (TDD §7, Phase 3). The library runs LibRaw in
 * its own Web Worker; this module adds:
 *  - lazy loading (the ~3MB WASM is only fetched when a RAW file appears)
 *  - a serialized decode queue (RAW decode is CPU-bound; one at a time)
 *  - a fast import path using the embedded JPEG preview when available
 *  - metadata → ExifData mapping
 */
import type { ExifData } from "@engine/domain/image-record"

export interface RawDecodeResult {
  bitmap: ImageBitmap
  /** Full sensor output dimensions (may exceed the bitmap for preview decodes). */
  fullWidth: number
  fullHeight: number
  exif: ExifData
  /** True when the bitmap came from the embedded JPEG preview, not a demosaic. */
  fromEmbeddedPreview: boolean
}

type LibRawModule = typeof import("libraw-wasm")
type LibRawInstance = InstanceType<LibRawModule["default"]>

let modulePromise: Promise<LibRawModule> | null = null
let queue: Promise<unknown> = Promise.resolve()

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
 * Expands packed RGB (colors=3) into RGBA ImageData-compatible bytes.
 * @param data - LibRaw's packed pixels.
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @param colors - Channels per pixel.
 * @param bits - Bits per channel (8 or 16).
 * @returns RGBA ImageData.
 */
function toImageData(
  data: Uint8Array | Uint16Array,
  width: number,
  height: number,
  colors: number,
  bits: number
): ImageData {
  const out = new Uint8ClampedArray(width * height * 4)
  const pixels = width * height
  const shift = bits === 16 ? 8 : 0
  for (let i = 0; i < pixels; i++) {
    const src = i * colors
    const dst = i * 4
    if (colors >= 3) {
      out[dst] = data[src] >> shift
      out[dst + 1] = data[src + 1] >> shift
      out[dst + 2] = data[src + 2] >> shift
    } else {
      const g = data[src] >> shift
      out[dst] = g
      out[dst + 1] = g
      out[dst + 2] = g
    }
    out[dst + 3] = 255
  }
  return new ImageData(out, width, height)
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

/** Import only reads the embedded preview or a half-size demosaic; a full demosaic on a phone is slower. */
const IMPORT_TIMEOUT_MS = 45_000
const FULL_TIMEOUT_MS = 120_000

/**
 * Fast decode for import: embedded JPEG preview when it is large enough,
 * otherwise a half-size demosaic. Returns full sensor dimensions in metadata.
 * @param file - The RAW file.
 * @returns The preview bitmap, full sensor size and EXIF.
 */
export function decodeRawForImport(file: File): Promise<RawDecodeResult> {
  return enqueue(async () => {
    const buffer = await file.arrayBuffer()
    return withInstance(buffer, { useCameraWb: true, halfSize: true }, IMPORT_TIMEOUT_MS, async raw => {
      const meta = (await raw.metadata(false)) as Record<string, unknown> | undefined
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
              return { bitmap, fullWidth, fullHeight, exif, fromEmbeddedPreview: true }
            }
            bitmap.close()
          }
        } catch {
          /* fall through to demosaic */
        }

      const img = await raw.imageData()
      if (!img) throw new Error("RAW decode produced no image data")
      const imageData = toImageData(img.data, img.width, img.height, img.colors, img.bits)
      const bitmap = await createImageBitmap(imageData)
      return {
        bitmap,
        fullWidth: fullWidth || img.width,
        fullHeight: fullHeight || img.height,
        exif,
        fromEmbeddedPreview: false
      }
    })
  })
}

/**
 * Full-resolution demosaic for Develop/Export (camera WB, AHD quality).
 * @param file - The RAW file.
 * @returns The full-resolution bitmap and EXIF.
 */
export function decodeRawFull(file: File): Promise<RawDecodeResult> {
  return enqueue(async () => {
    const buffer = await file.arrayBuffer()
    return withInstance(buffer, { useCameraWb: true, outputBps: 8, userQual: 3 }, FULL_TIMEOUT_MS, async raw => {
      const meta = (await raw.metadata(false)) as Record<string, unknown> | undefined
      const exif = mapMetadata(meta)
      const img = await raw.imageData()
      if (!img) throw new Error("RAW decode produced no image data")
      const imageData = toImageData(img.data, img.width, img.height, img.colors, img.bits)
      const bitmap = await createImageBitmap(imageData)
      return {
        bitmap,
        fullWidth: img.width,
        fullHeight: img.height,
        exif,
        fromEmbeddedPreview: false
      }
    })
  })
}
