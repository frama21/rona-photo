/**
 * The RAW Process Version 2 input/output transform of the ADJUST pass (ADR-0022), spliced into FRAG_ADJUST and
 * MODULE_ADJUST. With a linear RAW source: camera RGB → linear Rec.2020 (matrix), white-balance delta and exposure
 * in linear light, Rec.2020 → linear sRGB with soft gamut mapping, then the pass's single sRGB encode. Any other
 * source keeps the display-referred path (sRGB decode → gains → encode) bit for bit.
 */

/** GLSL uniforms and helper for FRAG_ADJUST (declared after COMMON, so `lumaOf` exists). */
export const PV2_ADJUST_GLSL = /* glsl */ `
uniform int uInputLinear;   // 1 = PV2 linear camera RGB source
uniform mat3 uCamToWork;    // camera RGB -> linear Rec.2020
uniform mat3 uWorkToOut;    // linear Rec.2020 -> linear sRGB
uniform vec4 uProfCurve;    // contrast, pivot, white, enabled
uniform vec4 uProfLook;     // saturation, amount, protect centre, protect width
uniform vec4 uProfSector[2];// centre, width, hue shift, saturation
uniform vec4 uProfGate;     // min relative chroma of sector 0, 1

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
// Returns the sRGB-encoded colour; mirrors finishPv2 in core/color/profiles (ADR-0023).
fn pv2Output(work: vec3<f32>) -> vec3<f32> {
  if (u.d[4].y < 0.5) { return lin2srgb(work); }
  let plain = gamutCompress(pv2ToOut(work));
  var curved = plain;
  if (u.d[23].w > 0.5) { curved = gamutCompress(pv2ToOut(profCurve(work))); }
  let looked = profLook(min(curved, vec3<f32>(1.0)));
  let base = lin2srgb(plain);
  return max(base + (lin2srgb(looked) - base) * u.d[24].y, vec3<f32>(0.0));
}
`

/** Number of vec4 in MODULE_ADJUST's uniform block (17 base + 6 matrix rows + 5 profile: d[23..27]). */
export const ADJUST_UNIFORM_VEC4 = 28
