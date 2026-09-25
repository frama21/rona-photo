/** RGB + luminance histogram computation with clipping detection (PRD L3.1). */
import { makeCanvas } from "@/core/helpers"

export interface ChannelFlags {
  r: boolean
  g: boolean
  b: boolean
}

export interface HistogramData {
  r: Uint32Array
  g: Uint32Array
  b: Uint32Array
  luma: Uint32Array
  maxCount: number
  clippedShadows: boolean
  clippedHighlights: boolean
  /** Same clipping check as `clippedShadows`, broken out per channel (e.g. a pure-red clip lights only `r`). */
  clippedShadowsChannels: ChannelFlags
  /** Same clipping check as `clippedHighlights`, broken out per channel. */
  clippedHighlightsChannels: ChannelFlags
}

/**
 * Counts R, G, B and luminance values into 256 bins each, and the clipped shadow/highlight fractions.
 * @param imageData - The pixels.
 * @returns The histogram.
 */
export function computeHistogram(imageData: ImageData): HistogramData {
  const r = new Uint32Array(256)
  const g = new Uint32Array(256)
  const b = new Uint32Array(256)
  const luma = new Uint32Array(256)
  const { data } = imageData

  // Sample at most ~250k pixels for speed
  const totalPixels = data.length / 4
  const stride = Math.max(1, Math.floor(totalPixels / 250_000)) * 4

  let counted = 0
  for (let i = 0; i < data.length; i += stride) {
    // Skip transparent pixels: areas outside the frame (rotation, keystone,
    // crop) are not part of the photo and would fake a black spike.
    if (data[i + 3] < 8) continue
    const rv = data[i]
    const gv = data[i + 1]
    const bv = data[i + 2]
    r[rv]++
    g[gv]++
    b[bv]++
    luma[Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv)]++
    counted++
  }

  let maxCount = 0
  // Ignore the extreme bins when normalizing so spikes don't flatten the curve
  for (let i = 1; i < 255; i++) {
    maxCount = Math.max(maxCount, r[i], g[i], b[i], luma[i])
  }
  maxCount = Math.max(maxCount, 1)

  const clipThreshold = Math.max(counted, 1) * 0.003
  const clippedShadowsChannels = { r: r[0] > clipThreshold, g: g[0] > clipThreshold, b: b[0] > clipThreshold }
  const clippedHighlightsChannels = {
    r: r[255] > clipThreshold,
    g: g[255] > clipThreshold,
    b: b[255] > clipThreshold
  }
  const clippedShadows = r[0] + g[0] + b[0] > clipThreshold * 3
  const clippedHighlights = r[255] + g[255] + b[255] > clipThreshold * 3

  return {
    r,
    g,
    b,
    luma,
    maxCount,
    clippedShadows,
    clippedHighlights,
    clippedShadowsChannels,
    clippedHighlightsChannels
  }
}

/**
 * Grabs downsampled pixels from any canvas for histogram computation.
 * @param source - The rendered canvas.
 * @param maxDim - Longest side of the sample.
 * @returns The sampled pixels, or null for an empty canvas.
 */
export function samplePixels(source: HTMLCanvasElement | OffscreenCanvas, maxDim = 256): ImageData | null {
  const scale = Math.min(1, maxDim / Math.max(source.width, source.height))
  const w = Math.max(1, Math.round(source.width * scale))
  const h = Math.max(1, Math.round(source.height * scale))
  if (source.width === 0 || source.height === 0) return null
  const canvas = makeCanvas(w, h)
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!ctx) return null
  ctx.drawImage(source, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

export type TonalRange = "shadows" | "midtones" | "highlights"

export interface HistogramSummary {
  clippedShadows: boolean
  clippedHighlights: boolean
  /** Where most of the luminance falls (thirds of 0…255); null for an empty histogram. */
  dominant: TonalRange | null
}

/**
 * Reduces a histogram to what a screen-reader user needs (SRS-CTL-010 text summary).
 * @param data - The histogram.
 * @returns Where most tones sit and whether shadows or highlights clip.
 */
export function summarizeHistogram(data: HistogramData): HistogramSummary {
  const thirds = [0, 0, 0]
  for (let i = 0; i < 256; i++) thirds[i < 85 ? 0 : i < 171 ? 1 : 2] += data.luma[i]
  const total = thirds[0] + thirds[1] + thirds[2]
  const ranges: TonalRange[] = ["shadows", "midtones", "highlights"]
  const top = thirds.indexOf(Math.max(...thirds))
  return {
    clippedShadows: data.clippedShadows,
    clippedHighlights: data.clippedHighlights,
    dominant: total === 0 ? null : ranges[top]
  }
}
