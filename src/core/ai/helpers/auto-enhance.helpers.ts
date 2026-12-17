/**
 * Heuristic auto-enhance & auto white balance (PRD FR-AI-001/003).
 * Algorithmic fallbacks that run instantly on-device; the ONNX model path
 * (AISessionManager) plugs in during Phase 3 without changing callers.
 */

import { clamp, roundTo } from "@/core/helpers"
import type { EditSettings } from "@/core/entities/edit-settings"
import type { Stats } from "@/core/ai/types"

/**
 * Luminance histogram, percentiles and channel means of a (sampled) photo.
 * @param imageData - The sampled pixels.
 * @returns The statistics.
 */
function computeStats(imageData: ImageData): Stats {
  const { data } = imageData
  const hist = new Uint32Array(256)
  let sum = 0
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let satSum = 0
  const totalPixels = data.length / 4
  const stride = Math.max(1, Math.floor(totalPixels / 200_000)) * 4
  let sampled = 0

  for (let i = 0; i < data.length; i += stride) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const luma = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)
    hist[luma]++
    sum += luma
    sumR += r
    sumG += g
    sumB += b
    const mx = Math.max(r, g, b)
    const mn = Math.min(r, g, b)
    satSum += mx === 0 ? 0 : (mx - mn) / mx
    sampled++
  }

  /**
   * Luminance at a percentile of the histogram.
   * @param p - The percentile, 0-1.
   * @returns The luminance, 0-1.
   */
  const percentile = (p: number): number => {
    const target = sampled * p
    let acc = 0
    // The last bucket is the answer when no earlier one reaches the target (the buckets add up to `sampled`).
    for (let i = 0; i < 255; i++) {
      acc += hist[i]
      if (acc >= target) return i
    }
    return 255
  }

  return {
    mean: sum / sampled / 255,
    p1: percentile(0.01) / 255,
    p50: percentile(0.5) / 255,
    p99: percentile(0.99) / 255,
    shadowClip: (hist[0] + hist[1]) / sampled,
    highlightClip: (hist[254] + hist[255]) / sampled,
    meanR: sumR / sampled / 255,
    meanG: sumG / sampled / 255,
    meanB: sumB / sampled / 255,
    saturationMean: satSum / sampled
  }
}

/**
 * Gray-world auto white balance → temp/tint estimates (PRD FR-AI-003).
 * @param imageData - The sampled pixels.
 * @returns Temperature and tint.
 */
export function estimateAutoWB(imageData: ImageData): { temp: number; tint: number } {
  const stats = computeStats(imageData)
  const { meanR, meanG, meanB } = stats
  const gray = (meanR + meanG + meanB) / 3
  if (gray < 0.01) return { temp: 5500, tint: 0 }

  // R/B imbalance → temperature correction (warm image → lower temp to cool it)
  const rbRatio = meanR / Math.max(meanB, 0.01)
  // Map ratio deviations to Kelvin around D55
  const temp = clamp(Math.round(5500 / Math.pow(rbRatio, 0.9)), 2500, 20000)

  // Green vs magenta cast
  const gCast = meanG / Math.max((meanR + meanB) / 2, 0.01)
  const tint = clamp(Math.round((gCast - 1) * 400), -100, 100)

  return { temp, tint }
}

/**
 * Accumulates the radial-edge regression sums behind `estimateChromaticAberration`.
 * @param data - RGBA bytes.
 * @param w - Width.
 * @param h - Height.
 * @returns The sums and the sample count.
 */
function caRegressionSums(
  data: Uint8ClampedArray,
  w: number,
  h: number
): { sxx: number; sxyR: number; sxyB: number; n: number } {
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  const maxR = Math.hypot(cx, cy)
  const EDGE = 20 // min |radial green gradient| (0..255) to treat a pixel as an edge
  const step = Math.max(1, Math.floor(Math.min(w, h) / 480))
  /**
   * Green value at a pixel.
   * @param x - Column.
   * @param y - Row.
   * @returns The green byte.
   */
  const gAt = (x: number, y: number): number => data[(y * w + x) * 4 + 1]
  let sxx = 0
  let sxyR = 0
  let sxyB = 0
  let n = 0
  for (let y = 1; y < h - 1; y += step) {
    for (let x = 1; x < w - 1; x += step) {
      const dxc = x - cx
      const dyc = y - cy
      const r = Math.hypot(dxc, dyc)
      if (r < maxR * 0.2) continue // near the centre CA ≈ 0 and noisy
      const sx = dxc >= 0 ? 1 : -1
      const sy = dyc >= 0 ? 1 : -1
      // Radial green gradient: outward neighbour minus inward neighbour.
      const dG = (gAt(x + sx, y + sy) - gAt(x - sx, y - sy)) * 0.5
      if (Math.abs(dG) < EDGE) continue // only real edges carry a CA signal
      const i = (y * w + x) * 4
      const g = data[i + 1]
      const xv = dG * (r / maxR)
      sxx += xv * xv
      sxyR += xv * (data[i] - g)
      sxyB += xv * (data[i + 2] - g)
      n++
    }
  }
  return { sxx, sxyR, sxyB, n }
}

/**
 * First-order lateral chromatic-aberration estimate (PRD L3.7).
 *
 * Lateral CA displaces the R/B channels radially relative to G by an amount that
 * grows with radius, so at a high-contrast edge one channel "lags". Regressing
 * (R−G) and (B−G) against the radial green gradient × normalized radius recovers
 * that per-radius offset; the sign says which way the channel is shifted and the
 * magnitude maps to the shader's caRed/caBlue correction (uCA, 0.006, r²).
 *
 * It is intentionally a *conservative starting point* — the map from an edge
 * regression to the shader's tiny radial scale can't be calibrated exactly
 * without lens data, so `SCALE` is tuned low and the output clamped to ±60 (see
 * the sign/bounds unit test). Over-correcting would distort geometry, so we err
 * toward under-correcting and let the manual CA Red/Blue sliders refine.
 * @param imageData - The sampled pixels.
 * @returns Red and blue CA correction values.
 */
export function estimateChromaticAberration(imageData: ImageData): { caRed: number; caBlue: number } {
  const { data, width: w, height: h } = imageData
  if (w < 24 || h < 24) return { caRed: 0, caBlue: 0 }
  const { sxx, sxyR, sxyB, n } = caRegressionSums(data, w, h)
  if (n < 24 || sxx < 1e-6) return { caRed: 0, caBlue: 0 }
  // (R−G) ≈ −δ·dG with δ = k·r outward, so a positive regression slope means the
  // channel lags outward; the shader samples that channel from a larger radius
  // for a positive caRed/caBlue, which cancels it — hence the leading minus.
  const SCALE = 5
  const caRed = clamp(Math.round((-sxyR / sxx) * SCALE), -60, 60)
  const caBlue = clamp(Math.round((-sxyB / sxx) * SCALE), -60, 60)
  return { caRed, caBlue }
}

/**
 * Histogram-driven auto enhance (PRD FR-AI-001).
 * @param imageData - The sampled pixels.
 * @returns Light values plus Vibrance and Saturation.
 */
export function computeAutoEnhance(imageData: ImageData): Partial<EditSettings> {
  const s = computeStats(imageData)

  // Exposure: pull median toward 0.45
  const exposure = clamp(roundTo(Math.log2(0.45 / Math.max(s.p50, 0.02)) * 0.6, 2), -1.5, 1.5)

  // Contrast: expand when the used range is narrow
  const range = Math.max(s.p99 - s.p1, 0.05)
  const contrast = clamp(Math.round((0.82 - range) * 80), -10, 35)

  // Recover clipped highlights / open shadows
  const highlights = clamp(Math.round(-s.highlightClip * 2200 - (s.p99 > 0.98 ? 15 : 0)), -60, 0)
  const shadows = clamp(Math.round(s.shadowClip * 1800 + (s.p1 < 0.02 ? 12 : 0)), 0, 50)

  // Endpoints
  const whites = clamp(Math.round((0.97 - s.p99) * 60), -20, 20)
  const blacks = clamp(Math.round((0.03 - s.p1) * 60), -20, 20)

  // Color pop for flat images
  const vibrance = clamp(Math.round((0.32 - s.saturationMean) * 90), 0, 30)

  const { temp, tint } = estimateAutoWB(imageData)

  return {
    exposure,
    contrast,
    highlights,
    shadows,
    whites,
    blacks,
    vibrance,
    temp,
    tint
  }
}
