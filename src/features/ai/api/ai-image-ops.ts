/**
 * Tiled image-to-image ONNX inference (PRD FR-AI-004/005, Phase 3).
 * Generic runner that splits a source image into overlapping tiles, feeds each
 * through an ONNX model via the shared session manager, and stitches the
 * results back together with linear seam blending. Models are NOT bundled;
 * a missing model surfaces as ModelMissingError before any work starts.
 */
import { aiSessions } from "./ai-session"
import { clamp01 } from "@engine/util"

const MODELS_BASE = (import.meta.env.VITE_MODELS_BASE_URL as string | undefined) ?? "/models/"

/** Thrown when the requested .onnx file is not deployed under /models/. */
export class ModelMissingError extends Error {
  readonly modelName: string

  constructor(modelName: string) {
    super(
      `AI model "${modelName}" is not installed. Place ${modelName}.onnx into ` +
        `public/models/ to enable this feature (see public/models/README.md).`
    )
    this.name = "ModelMissingError"
    this.modelName = modelName
  }
}

export interface Tile {
  x: number
  y: number
  w: number
  h: number
}

export interface TiledModelOptions {
  /** Square tile edge fed to the model (default 224). */
  tileSize?: number
  /** Pixels of overlap between neighboring tiles (default 16). */
  overlap?: number
  /** Output-size multiplier the model produces (default 1). */
  scale?: number
  /** Aborts the run at the next tile boundary (inference itself can't be interrupted). */
  signal?: AbortSignal
  /** Reports 0..1 progress after each tile. */
  onProgress?: (fraction: number) => void
}

/** Thrown when a run is cancelled via its AbortSignal. */
export class EnhancementCancelledError extends Error {
  constructor() {
    super("Enhancement cancelled")
    this.name = "EnhancementCancelledError"
  }
}

/**
 * Computes the tile rectangles covering a width×height source exactly.
 * Interior tiles are tileSize×tileSize and neighbors overlap by at least
 * `overlap` px; the trailing tile in each axis is pinned to the far edge.
 * Sources smaller than tileSize yield a single full-size tile.
 * @param width - Source width in pixels.
 * @param height - Source height in pixels.
 * @param tileSize - Tile side in pixels.
 * @param overlap - Minimum overlap between neighbours.
 * @returns The tiles.
 */
export function computeTileGrid(width: number, height: number, tileSize: number, overlap: number): Tile[] {
  /**
   * Tile start offsets and lengths along one axis.
   * @param size - The axis length in pixels.
   * @returns One entry per tile.
   */
  const axisStarts = (size: number): Array<{ start: number; len: number }> => {
    if (size <= tileSize) return [{ start: 0, len: size }]
    const step = Math.max(1, tileSize - overlap)
    const starts: number[] = []
    for (let s = 0; s + tileSize < size; s += step) starts.push(s)
    starts.push(size - tileSize)
    return starts.map(start => ({ start, len: tileSize }))
  }

  const cols = axisStarts(width)
  const rows = axisStarts(height)
  const tiles: Tile[] = []
  for (const row of rows) {
    for (const col of cols) {
      tiles.push({ x: col.start, y: row.start, w: col.len, h: row.len })
    }
  }
  return tiles
}

/**
 * Linear seam-blend weight for the pixel at index `i` (0-based) inside an
 * overlap band of `overlap` pixels, counted from the tile's own edge inward.
 * Complementary by construction: seamWeight(i) + seamWeight(overlap-1-i) === 1,
 * so two overlapping tiles always blend to unity. Never returns 0, which keeps
 * weighted stitching division-safe on image borders.
 * @param i - Pixel index inside the band.
 * @param overlap - The band width.
 * @returns The weight, greater than 0 and at most 1.
 */
export function seamWeight(i: number, overlap: number): number {
  if (overlap <= 0) return 1
  return (i + 1) / (overlap + 1)
}

/**
 * 1D per-pixel tile weight: ramps up/down within `overlap` px of either edge.
 * @param i - Pixel index along the axis.
 * @param len - The tile's length along the axis.
 * @param overlap - The band width.
 * @returns The weight.
 */
function axisWeight(i: number, len: number, overlap: number): number {
  const fromStart = i < overlap ? seamWeight(i, overlap) : 1
  const fromEnd = len - 1 - i < overlap ? seamWeight(len - 1 - i, overlap) : 1
  return Math.min(fromStart, fromEnd)
}

/**
 * The 2D context of an offscreen canvas, or throws.
 * @param canvas - The canvas.
 * @param willReadFrequently - Hint for frequent getImageData calls.
 * @returns The context.
 */
function get2d(canvas: OffscreenCanvas, willReadFrequently = false): OffscreenCanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { willReadFrequently })
  if (!ctx) throw new Error("2D canvas context unavailable")
  return ctx
}

/**
 * Throws ModelMissingError unless /models/<name>.onnx answers a HEAD probe.
 * @param modelName - The model's file name without `.onnx`.
 */
async function assertModelAvailable(modelName: string): Promise<void> {
  const url = `${MODELS_BASE}${modelName}.onnx`
  try {
    const response = await fetch(url, { method: "HEAD" })
    if (!response.ok) throw new ModelMissingError(modelName)
  } catch (err) {
    if (err instanceof ModelMissingError) throw err
    // Network-level failure (offline, blocked) — treat as unavailable.
    throw new ModelMissingError(modelName)
  }
}

/**
 * Runs an image-to-image ONNX model over the source in overlapping tiles.
 * Each tile becomes a Float32 CHW [1,3,h,w] tensor normalized to 0..1; the
 * model output [1,3,h*scale,w*scale] is clamped and accumulated into the
 * output canvas with linear seam weights, then normalized by total weight.
 * @param modelName - The model's file name without `.onnx`.
 * @param source - The input image.
 * @param opts - Tile size, overlap, scale, progress and cancellation.
 * @returns The model's output image.
 */
export async function runTiledImageModel(
  modelName: string,
  source: ImageBitmap | OffscreenCanvas,
  opts: TiledModelOptions = {}
): Promise<OffscreenCanvas> {
  const { tileSize = 224, overlap = 16, scale = 1, signal, onProgress } = opts

  // Fail fast with actionable UX before any expensive work.
  await assertModelAvailable(modelName)

  const { width, height } = source
  const outW = Math.round(width * scale)
  const outH = Math.round(height * scale)

  {
    const srcCanvas = new OffscreenCanvas(width, height)
    const srcCtx = get2d(srcCanvas, true)
    srcCtx.drawImage(source, 0, 0)

    const tiles = computeTileGrid(width, height, tileSize, overlap)

    // Weighted accumulation buffers: linear seam blending falls out of
    // per-pixel weights that ramp across the overlap, normalized at the end.
    const acc = new Float32Array(outW * outH * 3)
    const weightSum = new Float32Array(outW * outH)

    for (let t = 0; t < tiles.length; t++) {
      // Cancellation lands at the next tile boundary — an in-flight ORT
      // inference can't be interrupted, so denoise tiles are the slowest to stop.
      if (signal?.aborted) throw new EnhancementCancelledError()
      const { x, y, w, h } = tiles[t]
      const tileImage = srcCtx.getImageData(x, y, w, h)
      const pixels = w * h
      const chw = new Float32Array(3 * pixels)
      for (let p = 0; p < pixels; p++) {
        chw[p] = tileImage.data[p * 4] / 255
        chw[pixels + p] = tileImage.data[p * 4 + 1] / 255
        chw[2 * pixels + p] = tileImage.data[p * 4 + 2] / 255
      }

      const input = await aiSessions.createTensor(chw, [1, 3, h, w])
      const outputs = await aiSessions.run(modelName, input)
      const output = Object.values(outputs)[0]
      if (!output) throw new Error(`Model "${modelName}" produced no output tensor`)

      const dims = output.dims
      const oh = Number(dims[2] ?? h * scale)
      const ow = Number(dims[3] ?? w * scale)
      const outData = output.data as Float32Array
      const outPixels = ow * oh
      const scaledOverlap = Math.max(1, Math.round(overlap * scale))

      for (let py = 0; py < oh; py++) {
        const destY = Math.round(y * scale) + py
        if (destY < 0 || destY >= outH) continue
        const wy = axisWeight(py, oh, scaledOverlap)
        for (let px = 0; px < ow; px++) {
          const destX = Math.round(x * scale) + px
          if (destX < 0 || destX >= outW) continue
          const wgt = Math.min(axisWeight(px, ow, scaledOverlap), wy)
          const si = py * ow + px
          const di = destY * outW + destX
          acc[di * 3] += clamp01(outData[si]) * wgt
          acc[di * 3 + 1] += clamp01(outData[outPixels + si]) * wgt
          acc[di * 3 + 2] += clamp01(outData[2 * outPixels + si]) * wgt
          weightSum[di] += wgt
        }
      }

      onProgress?.((t + 1) / tiles.length)
    }

    const outCanvas = new OffscreenCanvas(outW, outH)
    const outCtx = get2d(outCanvas)
    const outImage = outCtx.createImageData(outW, outH)
    for (let p = 0; p < outW * outH; p++) {
      const s = weightSum[p] || 1
      outImage.data[p * 4] = Math.round((acc[p * 3] / s) * 255)
      outImage.data[p * 4 + 1] = Math.round((acc[p * 3 + 1] / s) * 255)
      outImage.data[p * 4 + 2] = Math.round((acc[p * 3 + 2] / s) * 255)
      outImage.data[p * 4 + 3] = 255
    }
    outCtx.putImageData(outImage, 0, 0)

    return outCanvas
  }
}

/**
 * AI noise reduction (FR-AI-004): runs the 'denoise' model at 1:1 and blends
 * the result over the source by strength (0 = original, 100 = fully denoised).
 * @param source - The input image.
 * @param strength0to100 - Blend strength.
 * @param run - Progress callback and cancellation signal.
 * @returns The denoised image.
 */
export async function applyAINoiseReduction(
  source: ImageBitmap | OffscreenCanvas,
  strength0to100: number,
  run: Pick<TiledModelOptions, "signal" | "onProgress"> = {}
): Promise<OffscreenCanvas> {
  const denoised = await runTiledImageModel("denoise", source, { scale: 1, ...run })
  const alpha = Math.min(100, Math.max(0, strength0to100)) / 100
  if (alpha >= 1) return denoised

  const canvas = new OffscreenCanvas(source.width, source.height)
  const ctx = get2d(canvas)
  ctx.drawImage(source, 0, 0)
  ctx.globalAlpha = alpha
  ctx.drawImage(denoised, 0, 0)
  ctx.globalAlpha = 1
  return canvas
}

/**
 * AI super-resolution (FR-AI-005): runs the 'superres-x4' model at 4x and
 * downsamples to 2x when requested (single ×4 model serves both factors).
 * @param source - The input image.
 * @param scale - The upscale factor.
 * @param run - Progress callback and cancellation signal.
 * @returns The upscaled image.
 */
export async function applyAISuperResolution(
  source: ImageBitmap | OffscreenCanvas,
  scale: 2 | 4,
  run: Pick<TiledModelOptions, "signal" | "onProgress"> = {}
): Promise<OffscreenCanvas> {
  const upscaled = await runTiledImageModel("superres-x4", source, { scale: 4, ...run })
  if (scale === 4) return upscaled

  const w = source.width * 2
  const h = source.height * 2
  const canvas = new OffscreenCanvas(w, h)
  const ctx = get2d(canvas)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(upscaled, 0, 0, w, h)
  return canvas
}
