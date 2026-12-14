import { clamp } from "@/core/helpers"

/**
 * Relative luminance of linear-ish sRGB values in [0,1].
 * @param r - Red, 0-1.
 * @param g - Green, 0-1.
 * @param b - Blue, 0-1.
 * @returns The luminance, 0-1.
 */
export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * RGB [0,1] -> HSL with h in [0,360), s/l in [0,1].
 * @param r - Red, 0-1.
 * @param g - Green, 0-1.
 * @param b - Blue, 0-1.
 * @returns Hue in degrees, saturation and lightness.
 */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
  else if (max === g) h = ((b - r) / d + 2) * 60
  else h = ((r - g) / d + 4) * 60
  return [h, s, l]
}

/**
 * HSL (h in [0,360), s/l in [0,1]) -> RGB [0,1].
 * @param h - Hue in degrees.
 * @param s - Saturation, 0-1.
 * @param l - Lightness, 0-1.
 * @returns Red, green and blue, 0-1.
 */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l]
  /**
   * One RGB channel from the HSL helper values.
   * @param p - The lower bound helper.
   * @param q - The upper bound helper.
   * @param t - The hue offset for this channel, 0-1.
   * @returns The channel value, 0-1.
   */
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hn = h / 360
  return [hue2rgb(p, q, hn + 1 / 3), hue2rgb(p, q, hn), hue2rgb(p, q, hn - 1 / 3)]
}

/**
 * Approximate Planckian locus: color temperature (K) -> normalized RGB of the illuminant.
 * Based on Tanner Helland's polynomial fit, valid 1000K–40000K.
 * @param kelvin - Colour temperature in kelvin.
 * @returns The illuminant's red, green and blue, 0-1.
 */
export function kelvinToRgb(kelvin: number): [number, number, number] {
  const t = clamp(kelvin, 1000, 40000) / 100
  let r: number, g: number, b: number

  if (t <= 66) {
    r = 255
    g = clamp(99.4708025861 * Math.log(t) - 161.1195681661, 0, 255)
    b = t <= 19 ? 0 : clamp(138.5177312231 * Math.log(t - 10) - 305.0447927307, 0, 255)
  } else {
    r = clamp(329.698727446 * Math.pow(t - 60, -0.1332047592), 0, 255)
    g = clamp(288.1221695283 * Math.pow(t - 60, -0.0755148492), 0, 255)
    b = 255
  }
  return [r / 255, g / 255, b / 255]
}

/**
 * White balance gains for a target temp/tint. Reference is D55-ish (5500K).
 * Returns per-channel multipliers so that shifting temp warms/cools the image.
 * @param temp - Target temperature in kelvin.
 * @param tint - Green–magenta tint.
 * @returns Red, green and blue gains.
 */
export function whiteBalanceGains(temp: number, tint: number): [number, number, number] {
  const ref = kelvinToRgb(5500)
  const tgt = kelvinToRgb(temp)
  // Correcting for a bluer (higher-K) illuminant boosts red and cuts blue,
  // so higher Temp values make the image LOOK warmer (the usual Temp semantics).
  const r = ref[0] / tgt[0]
  let g = ref[1] / tgt[1]
  const b = ref[2] / tgt[2]
  // Tint: positive = magenta (boost R/B vs G), negative = green.
  const tintAmount = clamp(tint, -150, 150) / 150
  const tintScale = 1 + Math.abs(tintAmount) * 0.25
  if (tintAmount > 0) g /= tintScale
  else g *= tintScale
  // Normalize so overall luminance stays roughly constant.
  const lum = luminance(r, g, b)
  return [r / lum, g / lum, b / lum]
}

/**
 * sRGB EOTF (decode gamma).
 * @param c - An sRGB-encoded channel, 0-1.
 * @returns The linear value.
 */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

/**
 * sRGB OETF (encode gamma).
 * @param c - A linear channel, 0-1.
 * @returns The sRGB-encoded value.
 */
export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}
