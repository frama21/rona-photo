/**
 * CIE ΔE2000 between sRGB colours and images. Pure maths, no dependencies: the preview-parity tests (ADR-0030) and the
 * photo-match fit (ADR-0032) share it.
 */

/**
 * sRGB 0-255 → CIELAB (D65).
 * @param r - Red.
 * @param g - Green.
 * @param b - Blue.
 * @returns L*, a*, b*.
 */
export function srgbToLab(r: number, g: number, b: number): [number, number, number] {
  /**
   * An sRGB byte as linear light.
   * @param c - 0-255.
   * @returns Linear 0-1.
   */
  const lin = (c: number): number => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const [lr, lg, lb] = [lin(r), lin(g), lin(b)]
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883
  /**
   * The CIELAB companding function.
   * @param t - Relative tristimulus.
   * @returns f(t).
   */
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116)
  const [fx, fy, fz] = [f(x), f(y), f(z)]
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/**
 * ΔE2000 between two Lab colours (Sharma, Wu, Dalal 2005).
 * @param a - One colour.
 * @param b - The other.
 * @returns The difference.
 */
export function deltaE2000(a: [number, number, number], b: [number, number, number]): number {
  const rad = Math.PI / 180
  const [l1, a1, b1] = a
  const [l2, a2, b2] = b
  const c1 = Math.hypot(a1, b1)
  const c2 = Math.hypot(a2, b2)
  const cBar = (c1 + c2) / 2
  const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7)))
  const a1p = (1 + g) * a1
  const a2p = (1 + g) * a2
  const c1p = Math.hypot(a1p, b1)
  const c2p = Math.hypot(a2p, b2)
  /**
   * Hue angle in degrees, 0-360.
   * @param y - b component.
   * @param x - a' component.
   * @returns The angle.
   */
  const hue = (y: number, x: number): number => {
    if (x === 0 && y === 0) return 0
    const h = Math.atan2(y, x) / rad
    return h < 0 ? h + 360 : h
  }
  const h1p = hue(b1, a1p)
  const h2p = hue(b2, a2p)
  const dLp = l2 - l1
  const dCp = c2p - c1p
  let dhp = 0
  if (c1p * c2p !== 0) {
    dhp = h2p - h1p
    if (dhp > 180) dhp -= 360
    else if (dhp < -180) dhp += 360
  }
  const dHp = 2 * Math.sqrt(c1p * c2p) * Math.sin((dhp * rad) / 2)
  const lBarP = (l1 + l2) / 2
  const cBarP = (c1p + c2p) / 2
  let hBarP = h1p + h2p
  if (c1p * c2p === 0) hBarP = h1p + h2p
  else if (Math.abs(h1p - h2p) <= 180) hBarP /= 2
  else hBarP = (hBarP + (h1p + h2p < 360 ? 360 : -360)) / 2
  const t =
    1 -
    0.17 * Math.cos((hBarP - 30) * rad) +
    0.24 * Math.cos(2 * hBarP * rad) +
    0.32 * Math.cos((3 * hBarP + 6) * rad) -
    0.2 * Math.cos((4 * hBarP - 63) * rad)
  const dTheta = 30 * Math.exp(-(((hBarP - 275) / 25) ** 2))
  const rc = 2 * Math.sqrt(cBarP ** 7 / (cBarP ** 7 + 25 ** 7))
  const sl = 1 + (0.015 * (lBarP - 50) ** 2) / Math.sqrt(20 + (lBarP - 50) ** 2)
  const sc = 1 + 0.045 * cBarP
  const sh = 1 + 0.015 * cBarP * t
  const rt = -Math.sin(2 * dTheta * rad) * rc
  return Math.sqrt((dLp / sl) ** 2 + (dCp / sc) ** 2 + (dHp / sh) ** 2 + rt * (dCp / sc) * (dHp / sh))
}

/**
 * Mean and 95th-percentile ΔE2000 between two equally sized RGBA8 images.
 * @param a - One image.
 * @param b - The other.
 * @returns The mean and the 95th percentile.
 */
export function imageDeltaE(a: ArrayLike<number>, b: ArrayLike<number>): { mean: number; p95: number } {
  if (a.length !== b.length) throw new Error(`Images differ in size: ${a.length} vs ${b.length}`)
  const values: number[] = []
  for (let i = 0; i < a.length; i += 4) {
    values.push(deltaE2000(srgbToLab(a[i], a[i + 1], a[i + 2]), srgbToLab(b[i], b[i + 1], b[i + 2])))
  }
  values.sort((x, y) => x - y)
  const mean = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length)
  return { mean, p95: values[Math.min(values.length - 1, Math.floor(values.length * 0.95))] ?? 0 }
}
