/**
 * The export pipeline for one photo (ADR-0026), run in the export worker: preflight → decode into a tile cache →
 * retouch baked into the cache → tiled render band by band → watermark + colour per band → streaming encoder →
 * file sink. Peak memory is set by the device profile's tile and band size, never by the photo's megapixels.
 * Everything is released when the photo ends, whatever the outcome.
 */
import { deepClone } from "@/core/helpers"
import { detailScaleFor } from "@/core/render/helpers/detail-scale.helpers"
import { croppedDimensions } from "@/core/render/helpers/crop-math.helpers"
import { OUTPUT_SHARPEN } from "@/core/export/constants/export-render.constants"
import { targetDimensions } from "@/core/export/helpers/export-dimensions.helpers"
import { resolveExportProfile } from "@/core/export/helpers/export-profile.helpers"
import { preflightExport } from "@/core/export/helpers/preflight.helpers"
import { computeHaloPx } from "@/core/export/helpers/halo.helpers"
import { detectExportCapabilities } from "./export-capabilities.service"
import { decodeIntoCache } from "./source-decode.service"
import { bakeRetouchIntoCache } from "./retouch-bake.service"
import { createTileRenderer } from "./tile-renderer.service"
import { renderTiled, TileRenderError } from "./tiled-render.service"
import { BandFinisher } from "./band-finish.service"
import { EXPORT_OUT_DIR } from "@/core/storage/constants/export-scratch.constants"
import { EXPORT_MIME as MIME, FALLBACK_PPI } from "@/core/export/constants/export-job.constants"
import { memorySink, opfsFileSink, writableSink } from "@/core/storage/services/byte-sink.service"
import type { ExportBackend, ExportProfile, PreflightInput } from "@/core/export/types/export-profile.types"
import type { TileRenderer } from "@/core/export/types/tiled-render.types"
import type { ByteSink, EncodeMeta, StreamingEncoder } from "@/core/codecs/encode/types/streaming-encoder.types"
import type {
  DecodedSource,
  ExportFailureCode,
  PhotoExportHooks,
  PhotoExportJob,
  PhotoExportResult
} from "@/core/export/types/export-job.types"
import type { ExportPhase } from "@/core/export/types/export-trace.types"

/** A photo that could not be exported, with a stable reason code the UI translates. */
export class ExportJobError extends Error {
  constructor(
    readonly code: ExportFailureCode,
    cause?: unknown
  ) {
    super(`export-${code}`)
    this.name = "ExportJobError"
    this.cause = cause
  }
}

/**
 * Maps any failure to an {@link ExportJobError}.
 * @param err - The failure.
 * @param fallback - Code for errors of unknown origin.
 * @returns The typed error.
 */
function asJobError(err: unknown, fallback: ExportFailureCode): ExportJobError {
  if (err instanceof ExportJobError) return err
  const name = (err as Error | undefined)?.name
  if (name === "AbortError") return new ExportJobError("cancelled", err)
  if (name === "ExportStorageError" || name === "QuotaExceededError") return new ExportJobError("storage", err)
  if (err instanceof TileRenderError) return new ExportJobError("render", err)
  return new ExportJobError(fallback, err)
}

/**
 * The backends to try, honouring the user's GPU preference (a forced WebGL2 skips WebGPU).
 * @param profile - The device profile.
 * @param pref - Settings ▸ Performance GPU backend.
 * @returns Backends, best first.
 */
export function backendsFor(profile: ExportProfile, pref: PhotoExportJob["gpuBackend"]): ExportBackend[] {
  return pref === "webgl2" ? profile.backends.filter(b => b !== "webgpu") : profile.backends
}

/**
 * Opens where the file goes: a file in the user's folder, or OPFS (falling back to a bounded memory sink).
 * @param job - The photo.
 * @param type - MIME type.
 * @param memoryLimit - Limit for the memory fallback.
 * @returns The sink.
 */
async function openSink(job: PhotoExportJob, type: string, memoryLimit: number): Promise<ByteSink> {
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

/**
 * The PPI the export keeps: the source file's own (from the catalog, else read from the file), else FALLBACK_PPI.
 * @param job - The photo.
 * @returns Pixels per inch.
 */
async function sourcePpi(job: PhotoExportJob): Promise<number> {
  if (job.sourcePpi) return job.sourcePpi
  const { extractExif } = await import("@/core/codecs/exif/helpers/extract-exif.helpers")
  const file = new File([job.source], job.sourceName, { type: job.source.type })
  return (await extractExif(file).catch(() => undefined))?.ppi ?? FALLBACK_PPI
}

/**
 * The encoder metadata: size, resolution, Exif (copied or synthesised, GPS only when opted in), TIFF text tags and
 * the ICC profile of wide-gamut output.
 * @param job - The photo.
 * @param settings - The effective export settings.
 * @param width - Output width.
 * @param height - Output height.
 * @param bitDepth - Output bit depth.
 * @returns The metadata.
 */
async function encodeMeta(
  job: PhotoExportJob,
  settings: PhotoExportJob["settings"],
  width: number,
  height: number,
  bitDepth: 8 | 16
): Promise<EncodeMeta> {
  const meta: EncodeMeta = { width, height, bitDepth, ppi: await sourcePpi(job), quality: settings.quality }
  if (settings.format === "jpeg" && job.originalForExif) {
    const { extractJpegExifSegment } = await import("@/core/codecs/exif/helpers/jpeg-exif.helpers")
    meta.exifApp1 = extractJpegExifSegment(new Uint8Array(await job.originalForExif.arrayBuffer()))
  } else if (job.exifSource) {
    const exif = await import("@/core/codecs/exif/helpers/exif-writer.helpers")
    if (settings.format === "tiff") {
      const tags = exif.baselineTiffTags({ ...job.exifSource, width, height })
      meta.tiffText = Object.fromEntries(
        Object.entries(tags).map(([k, v]) => [Number(k.slice(1)), String(v[0])])
      ) as EncodeMeta["tiffText"]
    } else meta.exifTiff = exif.buildExifBlock({ ...job.exifSource, width, height })
  }
  if (settings.colorSpace !== "srgb") {
    const { iccProfileFor } = await import("@/core/codecs/encode/services/icc-profiles.service")
    meta.icc = iccProfileFor(settings.colorSpace)
  }
  return meta
}

/**
 * The streaming encoder for the export format.
 * @param format - JPEG, PNG or TIFF.
 * @param sink - Where the bytes go.
 * @param bandHeight - TIFF rows per strip.
 * @returns The encoder.
 */
async function encoderFor(
  format: PhotoExportJob["settings"]["format"],
  sink: ByteSink,
  bandHeight: number
): Promise<StreamingEncoder> {
  if (format === "jpeg")
    return (await import("@/core/codecs/encode/services/streaming-jpeg.service")).createJpegEncoder(sink)
  if (format === "png")
    return (await import("@/core/codecs/encode/services/streaming-png.service")).createPngEncoder(sink)
  return (await import("@/core/codecs/encode/services/streaming-tiff.service")).createTiffEncoder(sink, bandHeight)
}

/**
 * Exports one photo through the tiled pipeline.
 * @param job - The photo and its settings.
 * @param hooks - Progress, phase trace and cancellation.
 * @returns The finished file and how it was made.
 */
export async function exportPhoto(job: PhotoExportJob, hooks: PhotoExportHooks): Promise<PhotoExportResult> {
  const start = performance.now()
  let phase = "preflight" as ExportPhase
  let phaseStart = start
  let live = 0
  let backend = "none"
  let tileSize = 0
  /**
   * Records the phase that just ended and starts the next.
   * @param next - The phase starting now.
   * @param error - Error code when the phase failed.
   */
  const endPhase = (next: ExportPhase, error?: string): void => {
    const now = performance.now()
    hooks.onPhase({
      phase,
      at: phaseStart - start,
      durationMs: now - phaseStart,
      liveBytes: live,
      backend,
      tileSize,
      error
    })
    phase = next
    phaseStart = now
  }

  const { editSettings } = job
  // TIFF stays sRGB, as the dialog says (no conversion, no profile): only JPEG/PNG carry a wide-gamut space.
  const settings = job.settings.format === "tiff" ? { ...job.settings, colorSpace: "srgb" as const } : job.settings
  const profile = resolveExportProfile(await detectExportCapabilities(job.hints))
  const exportSettings = deepClone(editSettings)
  // Output sharpening is its own unsharp term (radius in output pixels), not merged into the user's Amount (ADR-0049).
  const detail = {
    outputSharpen: OUTPUT_SHARPEN[settings.sharpenFor],
    fullLongEdge: Math.max(job.sourceWidth, job.sourceHeight) || undefined
  }
  const wants16 = settings.format !== "jpeg" && settings.bitDepth === 16 && profile.maxBitDepth === 16

  /**
   * Preflight for a source size: output size, memory and storage checks, auto-shrunk tile/band.
   * @param sw - Source width.
   * @param sh - Source height.
   * @param bpp - Source bytes per pixel in the cache.
   * @returns The output size and the parameters to use.
   */
  const plan = async (sw: number, sh: number, bpp: number) => {
    const crop = croppedDimensions(sw, sh, exportSettings, true)
    const out = targetDimensions(crop.width, crop.height, settings)
    const est = await navigator.storage?.estimate?.().catch(() => undefined)
    // Blur and sharpening reach grow with the detail scale, so the halo (and the tile memory estimate) do too.
    const haloPx = computeHaloPx(
      exportSettings,
      detailScaleFor(out, { width: sw, height: sh }, exportSettings, true, detail.fullLongEdge)
    )
    const input: PreflightInput = {
      outputWidth: out.width,
      outputHeight: out.height,
      sourceWidth: sw,
      sourceHeight: sh,
      sourceBytesPerPixel: bpp,
      bitDepth: wants16 ? 16 : 8,
      haloPx,
      sourceScale: crop.width / out.width,
      availableStorageBytes: est?.quota !== undefined ? est.quota - (est.usage ?? 0) : undefined
    }
    const result = preflightExport(input, profile)
    if (!result.ok) throw new ExportJobError(result.reason)
    live = result.estimate.total
    tileSize = result.tileSize
    return { out, result, haloPx }
  }

  let source: DecodedSource | null = null
  let renderer: TileRenderer | null = null
  let encoder: StreamingEncoder | null = null
  let finisher: BandFinisher | null = null
  try {
    await plan(job.sourceWidth, job.sourceHeight, job.sourceFormat === "raw" ? 8 : 4)
    endPhase("decode")
    try {
      source = await decodeIntoCache(job, profile.memoryBudgetBytes)
    } catch (err) {
      throw asJobError(err, "decode")
    }
    endPhase("cache-write")
    const { cache } = source
    await bakeRetouchIntoCache(cache, exportSettings.retouch, source.color)
    // Re-plan with the decoded size (an embedded preview is smaller than the catalogued size).
    const { out, result, haloPx } = await plan(cache.width, cache.height, cache.bytesPerPixel)
    // Frozen globals: every whole-image statistic the pass graph uses (Auto, dehaze) is already baked into the
    // settings, so tiles share them by construction; this phase only marks where a future one would be computed.
    endPhase("globals")

    const setup = {
      sourceKind: source.kind,
      color: source.color,
      match: exportSettings.cameraProfile.match,
      lut: job.lut,
      aiMaskBitmaps: job.aiMaskBitmaps
    }
    const backends = backendsFor(profile, job.gpuBackend)
    let bi = 0
    for (; bi < backends.length && !renderer; bi++)
      renderer = await createTileRenderer(backends[bi], setup, detail)
    if (!renderer) throw new ExportJobError("unavailable")
    backend = renderer.backend
    const bitDepth: 8 | 16 = wants16 && renderer.highBitDepth ? 16 : 8
    let retried = false

    const mime = MIME[settings.format]
    encoder = await encoderFor(
      settings.format,
      await openSink(job, mime, profile.memoryBudgetBytes),
      result.bandHeight
    )
    await encoder.begin(await encodeMeta(job, settings, out.width, out.height, bitDepth))
    finisher = new BandFinisher(out.width, out.height, settings, job.watermarkBlob)
    const bands = Math.ceil(out.height / result.bandHeight)
    endPhase("render-band")

    const enc = encoder
    const fin = finisher
    renderer = await renderTiled(
      {
        cache,
        settings: exportSettings,
        masks: job.masks,
        grainSeed: job.grainSeed,
        outputWidth: out.width,
        outputHeight: out.height,
        tileSize: result.tileSize,
        bandHeight: result.bandHeight,
        haloPx,
        bitDepth,
        maxTextureSize: profile.maxTextureSize,
        signal: hooks.signal,
        onBand: async (rows, y, count) => {
          await fin.finish(rows, y, count)
          await enc.writeRows(rows, count)
          const n = Math.floor(y / result.bandHeight) + 1
          hooks.onProgress({ band: n, bands })
          const now = performance.now()
          hooks.onPhase({
            phase: "render-band",
            at: phaseStart - start,
            durationMs: now - phaseStart,
            band: { n, of: bands },
            liveBytes: live,
            backend,
            tileSize
          })
          phaseStart = now
        },
        // Context lost: the same backend once more, then the next one for the rest of the photo.
        recover: async failed => {
          failed.dispose()
          let next: TileRenderer | null = null
          if (!retried) next = await createTileRenderer(failed.backend, setup, detail)
          else if (bi < backends.length) next = await createTileRenderer(backends[bi++], setup, detail)
          retried = true
          if (next) backend = next.backend
          return next
        }
      },
      renderer
    )
    endPhase("encode")
    const file = await encoder.finish()
    encoder = null
    endPhase("write")
    return { file, width: out.width, height: out.height, backend, fromEmbeddedPreview: source.fromEmbeddedPreview }
  } catch (err) {
    const e = asJobError(err, phase === "encode" || phase === "write" ? "encode" : "render")
    endPhase("cleanup", e.code)
    throw e
  } finally {
    await encoder?.abort().catch(() => undefined)
    finisher?.dispose()
    renderer?.dispose()
    await source?.cache.dispose()
    for (const { bitmap } of job.aiMaskBitmaps) bitmap.close()
    if (phase === "write") endPhase("cleanup")
  }
}
