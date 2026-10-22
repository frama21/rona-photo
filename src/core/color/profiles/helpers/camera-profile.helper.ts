/**
 * Camera-profile math (ADR-0023), mirrored 1:1 by the GLSL/WGSL `pv2Finish`: per-channel base curve in linear
 * Rec.2020, then a look (saturation and two hue sectors in the opponent plane, skin protected), blended with the
 * profile-less rendering by Amount. React-free and worker-safe.
 */

import type { CameraProfile, ProfileCurve } from "@/core/color/profiles/types/camera-profile.types"
import type { CameraProfileId, PhotoMatch } from "@/shared/entities/edit-settings"
import {
  CAMERA_PROFILES,
  LUMEN_COLOR,
  PROFILE_UNIFORM_FLOATS
} from "@/core/color/profiles/constants/camera-profiles.constant"
import { REC2020_TO_SRGB, SRGB_TO_REC2020 } from "@/core/color/constants/raw-color.constant"
import { applyMat3, compressGamut } from "@/core/color/helpers/raw-color.helper"

/**
 * The profile for an id; unknown ids get the default.
 * @param id - The profile id (untrusted).
 * @param match - The photo's own refinement of the default profile, if it has one.
 * @returns The profile.
 */
export function cameraProfileFor(id: string | undefined, match?: PhotoMatch): CameraProfile {
  // The default profile, refined for this photo (ADR-0032): its own curve, saturation and hue sectors.
  if (match && (id === undefined || id === LUMEN_COLOR.id))
    return {
      ...LUMEN_COLOR,
      version: LUMEN_COLOR.version + 1,
      curve: match.curve,
      saturation: match.saturation,
      sectors: match.sectors.map(s => ({ ...s, minChroma: 0 }))
    }
  return CAMERA_PROFILES[id as CameraProfileId] ?? LUMEN_COLOR
}

/**
 * The base curve for one channel.
 * @param x - Scene-linear value (baseline and exposure applied).
 * @param c - The curve.
 * @returns Display-linear value, 0-1.
 */
export function profileCurve(x: number, c: ProfileCurve): number {
  if (!(x > 0)) return 0 // NOSONAR: !(x > 0) also rejects NaN, x <= 0 would not
  const xa = Math.pow(x, c.contrast)
  return Math.min((c.white * xa) / (xa + Math.pow(c.pivot, c.contrast)), 1)
}

/**
 * Gaussian weight of a hue against a sector centre.
 * @param hue - Hue in degrees.
 * @param center - Centre in degrees.
 * @param width - Width in degrees (0 = no weight).
 * @returns Weight 0-1.
 */
function hueWeight(hue: number, center: number, width: number): number {
  if (width <= 0) return 0
  const d = Math.abs(((hue - center + 540) % 360) - 180)
  return Math.exp(-(d * d) / (2 * width * width))
}

/**
 * The look: global saturation, then each sector's hue rotation and saturation around the grey axis, never on the
 * protected (skin) hues and only above a sector's chroma gate.
 * @param rgb - Display-linear sRGB, non-negative.
 * @param p - The profile.
 * @returns The adjusted colour (non-negative).
 */
export function profileLook(rgb: [number, number, number], p: CameraProfile): [number, number, number] {
  const [r, g, b] = rgb
  const m = (r + g + b) / 3
  const x = (2 * r - g - b) / Math.sqrt(6)
  const y = (g - b) / Math.SQRT2
  const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
  const rel = Math.hypot(x, y) / (m + 1e-4)
  const free = 1 - hueWeight(hue, p.protect.center, p.protect.width)
  let shift = 0
  let sat = p.saturation
  for (const s of p.sectors) {
    const gate = s.minChroma > 0 ? smoothstep(s.minChroma, s.minChroma + 0.3, rel) : 1
    const w = hueWeight(hue, s.center, s.width) * free * gate
    shift += s.hueShift * w
    sat *= 1 + (s.saturation - 1) * w
  }
  const a = (shift * Math.PI) / 180
  const x2 = (x * Math.cos(a) - y * Math.sin(a)) * sat
  const y2 = (x * Math.sin(a) + y * Math.cos(a)) * sat
  return compressGamut(
    m + (2 * x2) / Math.sqrt(6),
    m - x2 / Math.sqrt(6) + y2 / Math.SQRT2,
    m - x2 / Math.sqrt(6) - y2 / Math.SQRT2
  )
}

/**
 * GLSL-style smoothstep.
 * @param e0 - Lower edge.
 * @param e1 - Upper edge.
 * @param v - The value.
 * @returns 0-1.
 */
function smoothstep(e0: number, e1: number, v: number): number {
  const t = Math.min(Math.max((v - e0) / (e1 - e0), 0), 1)
  return t * t * (3 - 2 * t)
}

/**
 * Finishes a PV2 pixel: linear Rec.2020 working colour → sRGB-encoded display colour through the profile.
 * @param work - Linear Rec.2020 (white balance, exposure and baseline applied).
 * @param p - The profile.
 * @param amount - Profile amount, 0-2 (1 = as designed).
 * @returns sRGB-encoded red, green, blue (may exceed 1 only on the profile-less side of an Amount below 1).
 */
export function finishPv2(
  work: [number, number, number],
  p: CameraProfile,
  amount: number
): [number, number, number] {
  const plain = compressGamut(...applyMat3(REC2020_TO_SRGB, ...work))
  const curved = p.curve
    ? compressGamut(
        ...applyMat3(REC2020_TO_SRGB, ...(work.map(v => profileCurve(v, p.curve!)) as [number, number, number]))
      )
    : plain
  const looked = profileLook(curved.map(v => Math.min(v, 1)) as [number, number, number], p)
  return [0, 1, 2].map(i => {
    const base = encodeUnclamped(plain[i])
    return Math.max(base + (encodeUnclamped(looked[i]) - base) * amount, 0)
  }) as [number, number, number]
}

/**
 * sRGB OETF without the upper clamp (the display-referred pipeline keeps headroom above 1).
 * @param c - Linear value.
 * @returns The encoded value.
 */
function encodeUnclamped(c: number): number {
  if (!(c > 0)) return 0 // NOSONAR: !(x > 0) also rejects NaN, x <= 0 would not
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

/**
 * Linear sRGB → linear Rec.2020 (for CPU callers holding sRGB-primaries data).
 * @param rgb - Linear sRGB.
 * @returns Linear Rec.2020.
 */
export function srgbToWorking(rgb: [number, number, number]): [number, number, number] {
  return applyMat3(SRGB_TO_REC2020, ...rgb)
}

/**
 * Packs a profile for the shaders: vec4 curve (contrast, pivot, white, enabled), vec4 look (saturation, amount,
 * protect centre, protect width), two vec4 sectors (centre, width, hue shift, saturation), vec4 gates.
 * @param p - The profile.
 * @param amount - Profile amount, 0-2.
 * @returns The packed floats ({@link PROFILE_UNIFORM_FLOATS} of them).
 */
export function profileUniforms(p: CameraProfile, amount: number): Float32Array {
  const d = new Float32Array(PROFILE_UNIFORM_FLOATS)
  if (p.curve) d.set([p.curve.contrast, p.curve.pivot, p.curve.white, 1], 0)
  d.set([p.saturation, amount, p.protect.center, p.protect.width], 4)
  p.sectors.slice(0, 2).forEach((s, i) => {
    d.set([s.center, s.width, s.hueShift, s.saturation], 8 + i * 4)
    d[16 + i] = s.minChroma
  })
  return d
}

/**
 * A fast, allocation-free `finishPv2` at Amount 100 for 8-bit display rendering of whole images: the curve and the
 * sRGB encode come from lookup tables and the look's hue weights from a per-degree table, leaving one `atan2` per
 * pixel. Matches `finishPv2` to within one 8-bit code value.
 * @param p - The profile.
 * @returns Writes the RGBA8 pixel for a linear Rec.2020 colour at `o`.
 */
export function createDisplayFinisher(
  p: CameraProfile
): (out: Uint8ClampedArray, o: number, r: number, g: number, b: number) => void {
  const EV_MIN = -20
  const EV_STEPS = 64 // per EV
  const EV_N = 28 * EV_STEPS
  const curve = new Float32Array(EV_N + 1)
  for (let i = 0; i <= EV_N; i++) curve[i] = p.curve ? profileCurve(2 ** (EV_MIN + i / EV_STEPS), p.curve) : 0
  const encode = new Uint8Array(8193)
  for (let i = 0; i <= 8192; i++) encode[i] = Math.round(encodeUnclamped(i / 8192) * 255)
  // Per-degree look: [cos, sin, satMul] for ungated sectors, and the gated sectors' weights separately.
  const lookCos = new Float32Array(360)
  const lookSin = new Float32Array(360)
  const lookSat = new Float32Array(360)
  const gated = p.sectors.filter(s => s.minChroma > 0)
  const gatedW = gated.map(() => new Float32Array(360))
  for (let h = 0; h < 360; h++) {
    const free = 1 - hueWeight(h, p.protect.center, p.protect.width)
    let shift = 0
    let sat = p.saturation
    for (const s of p.sectors) {
      if (s.minChroma > 0) continue
      const w = hueWeight(h, s.center, s.width) * free
      shift += s.hueShift * w
      sat *= 1 + (s.saturation - 1) * w
    }
    lookCos[h] = Math.cos((shift * Math.PI) / 180)
    lookSin[h] = Math.sin((shift * Math.PI) / 180)
    lookSat[h] = sat
    gated.forEach((s, i) => (gatedW[i][h] = hueWeight(h, s.center, s.width) * free))
  }
  const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = REC2020_TO_SRGB
  const S6 = Math.sqrt(6)
  /**
   * The curve at a linear value, interpolated from the log2 table.
   * @param v - Linear value.
   * @returns Display-linear value.
   */
  const curveOf = (v: number): number => {
    if (!(v > 0)) return 0 // NOSONAR: !(x > 0) also rejects NaN, x <= 0 would not
    const t = (Math.log2(v) - EV_MIN) * EV_STEPS
    if (t <= 0) return curve[0]
    if (t >= EV_N) return curve[EV_N]
    const i = Math.trunc(t)
    return curve[i] + (curve[i + 1] - curve[i]) * (t - i)
  }
  /**
   * sRGB byte for a display-linear value.
   * @param v - Display-linear value.
   * @returns The byte.
   */
  const enc = (v: number): number => {
    if (v <= 0) return encode[0]
    if (v >= 1) return encode[8192]
    return encode[Math.round(v * 8192)]
  }
  return (out, o, wr, wg, wb) => {
    const cr = p.curve ? curveOf(wr) : wr
    const cg = p.curve ? curveOf(wg) : wg
    const cb = p.curve ? curveOf(wb) : wb
    let r = a0 * cr + a1 * cg + a2 * cb
    let g = a3 * cr + a4 * cg + a5 * cb
    let b = a6 * cr + a7 * cg + a8 * cb
    let mn = Math.min(r, g, b)
    if (mn < 0) {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const t = l > 0 ? l / (l - mn) : 0
      r = Math.max(l + (r - l) * t, 0)
      g = Math.max(l + (g - l) * t, 0)
      b = Math.max(l + (b - l) * t, 0)
    }
    r = Math.min(r, 1)
    g = Math.min(g, 1)
    b = Math.min(b, 1)
    const m = (r + g + b) / 3
    const x = (2 * r - g - b) / S6
    const y = (g - b) / Math.SQRT2
    let hf = (Math.atan2(y, x) * 180) / Math.PI
    if (hf < 0) hf += 360
    const h0 = Math.floor(hf) % 360
    const h1 = (h0 + 1) % 360
    const f = hf - Math.floor(hf)
    let cs = lookCos[h0] + (lookCos[h1] - lookCos[h0]) * f
    let sn = lookSin[h0] + (lookSin[h1] - lookSin[h0]) * f
    let sat = lookSat[h0] + (lookSat[h1] - lookSat[h0]) * f
    const h = f < 0.5 ? h0 : h1
    if (gated.length) {
      const rel = Math.hypot(x, y) / (m + 1e-4)
      let shift = 0
      gated.forEach((s, i) => {
        const w = gatedW[i][h] * smoothstep(s.minChroma, s.minChroma + 0.3, rel)
        shift += s.hueShift * w
        sat *= 1 + (s.saturation - 1) * w
      })
      if (shift !== 0) {
        const a = Math.atan2(sn, cs) + (shift * Math.PI) / 180
        cs = Math.cos(a)
        sn = Math.sin(a)
      }
    }
    const x2 = (x * cs - y * sn) * sat
    const y2 = (x * sn + y * cs) * sat
    r = m + (2 * x2) / S6
    g = m - x2 / S6 + y2 / Math.SQRT2
    b = m - x2 / S6 - y2 / Math.SQRT2
    mn = Math.min(r, g, b)
    if (mn < 0) {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const t = l > 0 ? l / (l - mn) : 0
      r = l + (r - l) * t
      g = l + (g - l) * t
      b = l + (b - l) * t
    }
    out[o] = enc(r)
    out[o + 1] = enc(g)
    out[o + 2] = enc(b)
    out[o + 3] = 255
  }
}
