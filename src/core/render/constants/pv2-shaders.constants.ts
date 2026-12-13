import { CURVE_SAMPLES } from "@/shared/entities/edit-settings/constants/tone-curve.constants"
import {
  PV2_BLACKS,
  PV2_CONTRAST,
  PV2_HIGHLIGHTS,
  PV2_MID_GREY,
  PV2_SHADOWS,
  PV2_WHITES,
  REC2020_LUMA
} from "@/core/color/constants/pv2-tone.constants"

/**
 * The RAW Process Version 2 input/output transform of the ADJUST pass (ADR-0022), spliced into FRAG_ADJUST and
 * MODULE_ADJUST. With a linear RAW source: camera RGB → linear Rec.2020 (matrix), white-balance delta and exposure
 * in linear light, Rec.2020 → linear sRGB with soft gamut mapping, then the pass's single sRGB encode. Any other
 * source keeps the display-referred path (sRGB decode → gains → encode) bit for bit.
 */

/** EV mask expression shared by GLSL and WGSL (PV2 tone sliders, ADR-0024); `ev` and `u*` are defined by the caller. */
const TONE_EV = `
    hi * ${PV2_HIGHLIGHTS.ev} * smoothstep(${PV2_HIGHLIGHTS.from.toFixed(4)}, ${PV2_HIGHLIGHTS.to.toFixed(4)}, ev)
  + sh * ${PV2_SHADOWS.ev.toFixed(4)} * (1.0 - smoothstep(${PV2_SHADOWS.from.toFixed(4)}, ${PV2_SHADOWS.to.toFixed(4)}, ev))
  + wh * ${PV2_WHITES.ev.toFixed(4)} * smoothstep(${PV2_WHITES.from.toFixed(4)}, ${PV2_WHITES.to.toFixed(4)}, ev)
  + bl * ${PV2_BLACKS.ev.toFixed(4)} * (1.0 - smoothstep(${PV2_BLACKS.from.toFixed(4)}, ${PV2_BLACKS.to.toFixed(4)}, ev))
  + co * ${PV2_CONTRAST.slope.toFixed(4)} * clamp(ev, ${PV2_CONTRAST.min.toFixed(4)}, ${PV2_CONTRAST.max.toFixed(4)})`

/** Rec.2020 luma weights and middle grey as shader literals. */
const LUMA_2020 = REC2020_LUMA.map(v => v.toFixed(4)).join(", ")
const MID_GREY = PV2_MID_GREY.toFixed(4)

/** GLSL uniforms and helper for FRAG_ADJUST (declared after COMMON, so `lumaOf` exists). */
export const PV2_ADJUST_GLSL = /* glsl */ `
uniform int uInputLinear;   // 1 = PV2 linear camera RGB source
uniform mat3 uCamToWork;    // camera RGB -> linear Rec.2020
uniform mat3 uWorkToOut;    // linear Rec.2020 -> linear sRGB
uniform vec4 uProfCurve;    // contrast, pivot, white, enabled
uniform vec4 uProfLook;     // saturation, amount, protect centre, protect width
uniform vec4 uProfSector[2];// centre, width, hue shift, saturation
uniform vec4 uProfGate;     // min relative chroma of sector 0, 1
uniform vec4 uPv2Tone;      // highlights, shadows, whites, blacks (-1..1)
uniform float uPv2Contrast; // -1..1

// PV2 tone sliders: one exposure gain from the pixel's luminance, in EV around middle grey (ADR-0024).
vec3 pv2Tone(vec3 w) {
  float y = dot(w, vec3(${LUMA_2020}));
  if (y <= 0.0) return w;
  float ev = log2(y / ${MID_GREY});
  float hi = uPv2Tone.x; float sh = uPv2Tone.y; float wh = uPv2Tone.z; float bl = uPv2Tone.w; float co = uPv2Contrast;
  return w * exp2(${TONE_EV});
}

vec3 gamutCompress(vec3 c) {
  float mn = min(c.r, min(c.g, c.b));
  if (mn >= 0.0) return c;
  float l = lumaOf(c);
  if (l <= 0.0) return vec3(0.0);
  return max(mix(vec3(l), c, l / (l - mn)), vec3(0.0));
}

float profHueW(float hue, float center, float width) {
  if (width <= 0.0) return 0.0;
  float d = abs(mod(hue - center + 540.0, 360.0) - 180.0);
  return exp(-(d * d) / (2.0 * width * width));
}

vec3 profLook(vec3 c) {
  float m = (c.r + c.g + c.b) / 3.0;
  float x = (2.0 * c.r - c.g - c.b) / sqrt(6.0);
  float y = (c.g - c.b) / sqrt(2.0);
  float hue = mod(degrees(atan(y, x)) + 360.0, 360.0);
  float rel = length(vec2(x, y)) / (m + 1e-4);
  float free = 1.0 - profHueW(hue, uProfLook.z, uProfLook.w);
  float shift = 0.0;
  float sat = uProfLook.x;
  for (int i = 0; i < 2; i++) {
    float g = uProfGate[i] > 0.0 ? smoothstep(uProfGate[i], uProfGate[i] + 0.3, rel) : 1.0;
    float w = profHueW(hue, uProfSector[i].x, uProfSector[i].y) * free * g;
    shift += uProfSector[i].z * w;
    sat *= 1.0 + (uProfSector[i].w - 1.0) * w;
  }
  float a = radians(shift);
  float x2 = (x * cos(a) - y * sin(a)) * sat;
  float y2 = (x * sin(a) + y * cos(a)) * sat;
  return gamutCompress(vec3(m + 2.0 * x2 / sqrt(6.0), m - x2 / sqrt(6.0) + y2 / sqrt(2.0), m - x2 / sqrt(6.0) - y2 / sqrt(2.0)));
}

vec3 profCurve(vec3 x) {
  vec3 xa = pow(max(x, vec3(0.0)), vec3(uProfCurve.x));
  return min(uProfCurve.z * xa / (xa + pow(uProfCurve.y, uProfCurve.x)), vec3(1.0));
}

// Linear Rec.2020 -> sRGB-encoded display colour through the camera profile, blended with the profile-less
// rendering by Amount (ADR-0023). Mirrors finishPv2 in core/color/profiles.
vec3 pv2Finish(vec3 work) {
  work = pv2Tone(work);
  vec3 plain = gamutCompress(uWorkToOut * work);
  vec3 curved = uProfCurve.w > 0.5 ? gamutCompress(uWorkToOut * profCurve(work)) : plain;
  vec3 looked = profLook(min(curved, vec3(1.0)));
  vec3 base = lin2srgb(plain);
  return max(base + (lin2srgb(looked) - base) * uProfLook.y, vec3(0.0));
}
`

/** GLSL expression: the source colour in linear light. */
export const PV2_DECODE_GLSL = /* glsl */ `(uInputLinear == 1 ? uCamToWork * src.rgb : srgb2lin(src.rgb))`

/** GLSL expression: the sRGB-encoded colour that leaves the prologue. */
export const PV2_ENCODE_GLSL = /* glsl */ `(uInputLinear == 1 ? pv2Finish(lin) : lin2srgb(lin))`

/**
 * WGSL helpers for MODULE_ADJUST. Uniform layout: d[4].y = input is linear, d[17..19] = camera → Rec.2020 rows,
 * d[20..22] = Rec.2020 → sRGB rows, d[23..27] = camera profile (see `profileUniforms`).
 */
export const PV2_ADJUST_WGSL = /* wgsl */ `
fn gamutCompress(c: vec3<f32>) -> vec3<f32> {
  let mn = min(c.r, min(c.g, c.b));
  if (mn >= 0.0) { return c; }
  let l = lumaOf(c);
  if (l <= 0.0) { return vec3<f32>(0.0); }
  return max(mix(vec3<f32>(l), c, l / (l - mn)), vec3<f32>(0.0));
}
fn pv2Decode(c: vec3<f32>) -> vec3<f32> {
  if (u.d[4].y < 0.5) { return srgb2lin(c); }
  return vec3<f32>(dot(u.d[17].xyz, c), dot(u.d[18].xyz, c), dot(u.d[19].xyz, c));
}
fn pv2ToOut(c: vec3<f32>) -> vec3<f32> {
  return vec3<f32>(dot(u.d[20].xyz, c), dot(u.d[21].xyz, c), dot(u.d[22].xyz, c));
}
fn profHueW(hue: f32, center: f32, width: f32) -> f32 {
  if (width <= 0.0) { return 0.0; }
  let dd = abs(fmod(hue - center + 540.0, 360.0) - 180.0);
  return exp(-(dd * dd) / (2.0 * width * width));
}
fn profLook(c: vec3<f32>) -> vec3<f32> {
  let look = u.d[24];
  let m = (c.r + c.g + c.b) / 3.0;
  let x = (2.0 * c.r - c.g - c.b) / sqrt(6.0);
  let y = (c.g - c.b) / sqrt(2.0);
  let hue = fmod(degrees(atan2(y, x)) + 360.0, 360.0);
  let rel = length(vec2<f32>(x, y)) / (m + 1e-4);
  let free = 1.0 - profHueW(hue, look.z, look.w);
  var shift = 0.0;
  var sat = look.x;
  for (var i = 0; i < 2; i++) {
    let sec = u.d[25 + i];
    let gmin = u.d[27][i];
    var g = 1.0;
    if (gmin > 0.0) { g = smoothstep(gmin, gmin + 0.3, rel); }
    let w = profHueW(hue, sec.x, sec.y) * free * g;
    shift += sec.z * w;
    sat *= 1.0 + (sec.w - 1.0) * w;
  }
  let a = radians(shift);
  let x2 = (x * cos(a) - y * sin(a)) * sat;
  let y2 = (x * sin(a) + y * cos(a)) * sat;
  return gamutCompress(vec3<f32>(m + 2.0 * x2 / sqrt(6.0), m - x2 / sqrt(6.0) + y2 / sqrt(2.0), m - x2 / sqrt(6.0) - y2 / sqrt(2.0)));
}
fn profCurve(x: vec3<f32>) -> vec3<f32> {
  let c = u.d[23];
  let xa = pow(max(x, vec3<f32>(0.0)), vec3<f32>(c.x));
  return min(c.z * xa / (xa + pow(c.y, c.x)), vec3<f32>(1.0));
}
// PV2 tone sliders (ADR-0024): d[28] = highlights, shadows, whites, blacks; d[29].x = contrast.
fn pv2Tone(w: vec3<f32>) -> vec3<f32> {
  let y = dot(w, vec3<f32>(${LUMA_2020}));
  if (y <= 0.0) { return w; }
  let ev = log2(y / ${MID_GREY});
  let hi = u.d[28].x; let sh = u.d[28].y; let wh = u.d[28].z; let bl = u.d[28].w; let co = u.d[29].x;
  return w * exp2(${TONE_EV});
}
// Returns the sRGB-encoded colour; mirrors finishPv2 in core/color/profiles (ADR-0023).
fn pv2Output(workIn: vec3<f32>) -> vec3<f32> {
  if (u.d[4].y < 0.5) { return lin2srgb(workIn); }
  let work = pv2Tone(workIn);
  let plain = gamutCompress(pv2ToOut(work));
  var curved = plain;
  if (u.d[23].w > 0.5) { curved = gamutCompress(pv2ToOut(profCurve(work))); }
  let looked = profLook(min(curved, vec3<f32>(1.0)));
  let base = lin2srgb(plain);
  return max(base + (lin2srgb(looked) - base) * u.d[24].y, vec3<f32>(0.0));
}
`

/** MODULE_ADJUST's tone-curve slots (ADR-0052): d[30].x = on, d[31..] = the baked table, one rgb sample per vec4. */
export const ADJUST_CURVE_SLOT = 30

/**
 * Number of vec4 in MODULE_ADJUST's uniform block (17 base + 6 matrix rows + 5 profile + 2 PV2 tone: d[28..29],
 * then the tone curve: d[30] and CURVE_SAMPLES samples).
 */
export const ADJUST_UNIFORM_VEC4 = ADJUST_CURVE_SLOT + 1 + CURVE_SAMPLES
