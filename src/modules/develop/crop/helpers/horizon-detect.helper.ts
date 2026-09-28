import type { HorizonResult } from "@/modules/develop/crop/types/horizon-detect.types"
import {
  MAX_TILT_DEG,
  BIN_SIZE_DEG,
  BIN_COUNT,
  SMOOTH_RADIUS,
  MIN_MAGNITUDE,
  TOP_FRACTION,
  NO_HORIZON
} from "@/modules/develop/crop/constants/horizon-detect.constant"

/**
 * Rec. 709 luma of every pixel.
 * @param data - RGBA pixel data.
 * @param size - Pixel count.
 * @returns The grayscale plane.
 */
function toGray(data: Uint8ClampedArray, size: number): Float32Array {
  const gray = new Float32Array(size)
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]
  }
  return gray
}

/**
 * Sobel gradients over interior pixels, plus the magnitude threshold that keeps roughly the top 5% strongest
 * gradients (never below the floor).
 * @param gray - The grayscale plane.
 * @param width - Plane width.
 * @param height - Plane height.
 * @returns Per-pixel gradient components and magnitudes, and the threshold.
 */
function sobel(
  gray: Float32Array,
  width: number,
  height: number
): { gxs: Float32Array; gys: Float32Array; mags: Float32Array; threshold: number } {
  const gxs = new Float32Array(width * height)
  const gys = new Float32Array(width * height)
  const mags = new Float32Array(width * height)
  // Magnitude histogram (bin width 2) for the adaptive percentile threshold.
  const magHist = new Uint32Array(1024)
  let interior = 0
  for (let y = 1; y < height - 1; y++) {
    const row = y * width
    for (let x = 1; x < width - 1; x++) {
      const i = row + x
      const tl = gray[i - width - 1]
      const tc = gray[i - width]
      const tr = gray[i - width + 1]
      const ml = gray[i - 1]
      const mr = gray[i + 1]
      const bl = gray[i + width - 1]
      const bc = gray[i + width]
      const br = gray[i + width + 1]
      const gx = tr + 2 * mr + br - (tl + 2 * ml + bl)
      const gy = bl + 2 * bc + br - (tl + 2 * tc + tr)
      const mag = Math.hypot(gx, gy)
      gxs[i] = gx
      gys[i] = gy
      mags[i] = mag
      magHist[Math.min(1023, Math.floor(mag / 2))]++
      interior++
    }
  }

  let remaining = interior * TOP_FRACTION
  let cutoff = 0
  for (let b = 1023; b >= 0; b--) {
    remaining -= magHist[b]
    if (remaining <= 0) {
      cutoff = b * 2
      break
    }
  }
  return { gxs, gys, mags, threshold: Math.max(MIN_MAGNITUDE, cutoff) }
}

/**
 * Near-horizontal line orientation of a gradient, in degrees.
 * Line direction = atan2(gx, gy): perpendicular to the gradient, and the swap absorbs the y-down flip so
 * positive angle = visually CCW tilt.
 * @param gx - Horizontal gradient.
 * @param gy - Vertical gradient.
 * @returns The (mod 180) orientation normalised into [-90, 90).
 */
function lineAngle(gx: number, gy: number): number {
  const a = (Math.atan2(gx, gy) * 180) / Math.PI
  if (a >= 90) return a - 180
  if (a < -90) return a + 180
  return a
}

/**
 * Index of the peak of the smoothed (windowed-sum) orientation histogram.
 * @param hist - The orientation histogram.
 * @returns The peak bin.
 */
function peakBinOf(hist: Float64Array): number {
  let peakBin = 0
  let peakVal = -1
  for (let i = 0; i < BIN_COUNT; i++) {
    let s = 0
    const from = Math.max(0, i - SMOOTH_RADIUS)
    const to = Math.min(BIN_COUNT - 1, i + SMOOTH_RADIUS)
    for (let j = from; j <= to; j++) s += hist[j]
    if (s > peakVal) {
      peakVal = s
      peakBin = i
    }
  }
  return peakBin
}

/**
 * Estimates the horizon's tilt from strong, long near-horizontal edges (gradient orientation histogram).
 * @param imageData - The downsampled photo.
 * @returns The angle to level it, and how confident the estimate is.
 */
export function detectHorizonAngle(imageData: ImageData): HorizonResult {
  const { width, height, data } = imageData
  if (width < 3 || height < 3) return NO_HORIZON

  const { gxs, gys, mags, threshold } = sobel(toGray(data, width * height), width, height)

  // Orientation histogram of near-horizontal edges, weighted by magnitude.
  const hist = new Float64Array(BIN_COUNT)
  let total = 0
  for (let y = 1; y < height - 1; y++) {
    const row = y * width
    for (let x = 1; x < width - 1; x++) {
      const i = row + x
      const mag = mags[i]
      if (mag < threshold) continue
      const a = lineAngle(gxs[i], gys[i])
      if (a < -MAX_TILT_DEG || a > MAX_TILT_DEG) continue
      const bin = Math.min(BIN_COUNT - 1, Math.max(0, Math.round((a + MAX_TILT_DEG) / BIN_SIZE_DEG)))
      hist[bin] += mag
      total += mag
    }
  }
  if (total <= 0) return NO_HORIZON

  const peakBin = peakBinOf(hist)

  // Sub-bin refinement: magnitude-weighted mean angle around the peak.
  let wSum = 0
  let aSum = 0
  const from = Math.max(0, peakBin - SMOOTH_RADIUS)
  const to = Math.min(BIN_COUNT - 1, peakBin + SMOOTH_RADIUS)
  for (let j = from; j <= to; j++) {
    wSum += hist[j]
    aSum += hist[j] * (j * BIN_SIZE_DEG - MAX_TILT_DEG)
  }
  if (wSum <= 0) return NO_HORIZON

  return { angle: aSum / wSum, confidence: Math.min(1, wSum / total) }
}
