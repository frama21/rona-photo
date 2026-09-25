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

vec3 gamutCompress(vec3 c) {
  float mn = min(c.r, min(c.g, c.b));
  if (mn >= 0.0) return c;
  float l = lumaOf(c);
  if (l <= 0.0) return vec3(0.0);
  return max(mix(vec3(l), c, l / (l - mn)), vec3(0.0));
}
`

/** GLSL expression: the source colour in linear light. */
export const PV2_DECODE_GLSL = /* glsl */ `(uInputLinear == 1 ? uCamToWork * src.rgb : srgb2lin(src.rgb))`

/** GLSL expression: the linear colour ready for the sRGB encode. */
export const PV2_OUTPUT_GLSL = /* glsl */ `(uInputLinear == 1 ? gamutCompress(uWorkToOut * lin) : lin)`

/**
 * WGSL helpers for MODULE_ADJUST. Uniform layout: d[4].y = input is linear, d[17..19] = camera → Rec.2020 rows,
 * d[20..22] = Rec.2020 → sRGB rows.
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
fn pv2Output(c: vec3<f32>) -> vec3<f32> {
  if (u.d[4].y < 0.5) { return c; }
  return gamutCompress(vec3<f32>(dot(u.d[20].xyz, c), dot(u.d[21].xyz, c), dot(u.d[22].xyz, c)));
}
`

/** Number of vec4 in MODULE_ADJUST's uniform block (17 base + 6 for the two PV2 matrices). */
export const ADJUST_UNIFORM_VEC4 = 23
