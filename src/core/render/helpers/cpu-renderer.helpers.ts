/**
 * Canvas 2D / CPU fallback renderer (TDD §14.1: GPU error → Canvas 2D).
 * Implements the core Light & Color adjustments on ImageData. Masks, detail
 * and effects are skipped — graceful degradation, slower but functional.
 */
import { whiteBalanceGains, srgbToLinear, linearToSrgb } from "@/core/color/helpers/conversions.helpers"
import { clamp } from "@/core/helpers"
import { sampleToneCurve, toneCurveTable, type EditSettings } from "@/shared/entities/edit-settings"

/**
 * CPU fallback for the core adjustments (white balance, exposure, tone, vibrance, saturation), in place.
 * @param imageData - The pixels to adjust (mutated).
 * @param settings - The develop settings.
 * @returns The same ImageData.
 */
export function applyAdjustmentsCPU(imageData: ImageData, settings: EditSettings): ImageData {
  const { data } = imageData
  const gains = whiteBalanceGains(settings.temp, settings.tint)
  const expMult = Math.pow(2, settings.exposure)
  const contrast = settings.contrast / 100
  const highlights = settings.highlights / 100
  const shadows = settings.shadows / 100
  const whites = settings.whites / 100
  const blacks = settings.blacks / 100
  const saturation = settings.saturation / 100
  const vibrance = settings.vibrance / 100
  const mono = settings.monochrome
  const toneCurve = toneCurveTable(settings.toneCurve)

  // Precomputed sRGB<->linear lookup tables for speed
  const toLin = new Float32Array(256)
  for (let i = 0; i < 256; i++) toLin[i] = srgbToLinear(i / 255)

  /**
   * Hermite smoothstep.
   * @param e0 - Where the ramp starts.
   * @param e1 - Where the ramp ends.
   * @param x - The input.
   * @returns 0 before the ramp, 1 after it, smooth in between.
   */
  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)
  }

  for (let i = 0; i < data.length; i += 4) {
    let r = toLin[data[i]] * gains[0] * expMult
    let g = toLin[data[i + 1]] * gains[1] * expMult
    let b = toLin[data[i + 2]] * gains[2] * expMult

    r = linearToSrgb(Math.max(r, 0))
    g = linearToSrgb(Math.max(g, 0))
    b = linearToSrgb(Math.max(b, 0))

    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const hw = smoothstep(0.45, 0.95, luma)
    const sw = 1 - smoothstep(0.05, 0.55, luma)
    const ww = smoothstep(0.65, 1.0, luma)
    const bw = 1 - smoothstep(0.0, 0.35, luma)

    r += highlights * hw * 0.4 * (1 - r)
    g += highlights * hw * 0.4 * (1 - g)
    b += highlights * hw * 0.4 * (1 - b)
    r += shadows * sw * 0.35 * (1 - r)
    g += shadows * sw * 0.35 * (1 - g)
    b += shadows * sw * 0.35 * (1 - b)
    r *= 1 + whites * 0.3 * ww
    g *= 1 + whites * 0.3 * ww
    b *= 1 + whites * 0.3 * ww
    r += blacks * bw * 0.3 * r
    g += blacks * bw * 0.3 * g
    b += blacks * bw * 0.3 * b

    // S-curve contrast
    const k = contrast * 0.9
    /**
     * Contrast S-curve around mid-grey.
     * @param v - The channel value.
     * @returns The adjusted value.
     */
    const curve = (v: number) => {
      const t = clamp(v, 0, 1)
      return t + k * (t - 0.5) * (1 - Math.abs(2 * t - 1)) * 1.3
    }
    r = curve(r)
    g = curve(g)
    b = curve(b)

    // Tone curve (ADR-0052), the same baked table the GPU passes read
    if (toneCurve) {
      r = sampleToneCurve(toneCurve, 0, r)
      g = sampleToneCurve(toneCurve, 1, g)
      b = sampleToneCurve(toneCurve, 2, b)
    }

    const l2 = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if (mono) {
      r = g = b = l2
    } else {
      const satNow = Math.max(r, g, b) - Math.min(r, g, b)
      const vib = vibrance * (1 - clamp(satNow * 2.2, 0, 1))
      const satMult = 1 + vib * 1.2 + saturation
      r = l2 + (r - l2) * satMult
      g = l2 + (g - l2) * satMult
      b = l2 + (b - l2) * satMult
    }

    data[i] = clamp(Math.round(r * 255), 0, 255)
    data[i + 1] = clamp(Math.round(g * 255), 0, 255)
    data[i + 2] = clamp(Math.round(b * 255), 0, 255)
  }
  return imageData
}
