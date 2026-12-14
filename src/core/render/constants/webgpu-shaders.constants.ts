/**
 * WGSL port of the RONA pipeline (mirrors shaders.ts 1:1). One module per pass;
 * each declares its own bindings. Conventions shared across passes:
 *   - Vertex: full-screen triangle-strip (4 verts). vUV has V flipped so that
 *     render-uv === sample-uv under WebGPU's top-left texture origin (keeps the
 *     multi-pass chain internally consistent, matching WebGL2).
 *   - All 2D/3D samples use textureSampleLevel(..., 0.0): LOD is explicit (no
 *     mipmaps), which is also what lets sampling live in per-fragment branches.
 *   - Uniforms are packed as `struct U { d: array<vec4<f32>, N> }` — every slot
 *     is a 16-byte vec4, so the JS-side Float32Array layout has no padding
 *     surprises. Each pass documents its slot map.
 */

import { ADJUST_CURVE_SLOT, ADJUST_UNIFORM_VEC4, PV2_ADJUST_WGSL } from "./pv2-shaders.constants"
import { CURVE_SAMPLES } from "@/shared/entities/edit-settings/constants/tone-curve.constants"
import { COMMON } from "./webgpu-shader-common.constants"
import { BLUR_MAX_TAPS, BLUR_SIGMA_TEXELS } from "./detail-scale.constants"

const VERTEX = /* wgsl */ `
struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VSOut {
  var verts = array<vec2<f32>, 4>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0),
    vec2<f32>(-1.0, 1.0), vec2<f32>(1.0, 1.0)
  );
  let p = verts[vid];
  var out: VSOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  // Flip V: WebGPU texture origin is top-left, so this keeps sampled uv aligned
  // with the coordinate a fragment was rendered at (WebGL2 parity).
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}
`

const HEADER = COMMON + VERTEX

// ---------------------------------------------------------------- GEOMETRY
// Slots: 0=uCropRect(x,y,w,h) 1=(angle,scale,aspectSqueeze,distortion)
//        2=(flipX,flipY,perspV,perspH) 3=(offX,offY,caR,caB)
//        4=(defringe,lensVigAmt,lensVigMid,srcAspect) 5=(rotate90Turns,_,_,_)
//        6=tile (first pixel xy + full output size zw) 7=srcRegion (source pixels: origin xy + size zw)
//        5.yz = full source size in pixels
export const MODULE_GEOMETRY =
  HEADER +
  /* wgsl */ `
struct U { d: array<vec4<f32>, 8> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex0: texture_2d<f32>;

fn transformUV(uv: vec2<f32>) -> vec2<f32> {
  let uScale = u.d[1].y;
  let uAspectSqueeze = u.d[1].z;
  let uPerspective = vec2<f32>(u.d[2].z, u.d[2].w);
  let uOffset = vec2<f32>(u.d[3].x, u.d[3].y);
  let uAngle = u.d[1].x;
  let uSrcAspect = u.d[4].w;
  let uFlip = vec2<f32>(u.d[2].x, u.d[2].y);
  let uRotate90 = i32(u.d[5].x);

  var p = uv - 0.5;
  p = p / max(uScale, 0.01);
  p = p - uOffset * 0.5;
  p.x = p.x * (1.0 + uAspectSqueeze * 0.5);
  let wv = 1.0 + uPerspective.x * p.y * 1.2;
  let wh = 1.0 + uPerspective.y * p.x * 1.2;
  p.x = p.x / max(wv, 0.1);
  p.y = p.y / max(wh, 0.1);
  // Rotation uses the *effective* aspect — swapped when a hard quarter-turn is
  // active — since the fine straighten angle is calibrated to the photo as
  // currently displayed.
  var effAspect = uSrcAspect;
  if (uRotate90 == 1 || uRotate90 == 3) { effAspect = 1.0 / uSrcAspect; }
  var pa = vec2<f32>(p.x * effAspect, p.y);
  let cs = cos(uAngle);
  let sn = sin(uAngle);
  pa = vec2<f32>(pa.x * cs - pa.y * sn, pa.x * sn + pa.y * cs);
  p = vec2<f32>(pa.x / effAspect, pa.y);
  p = p * uFlip;
  return p + 0.5;
}

// Undoes a turns-step clockwise quarter-turn of the displayed frame, mapping
// a point back to where it lives in the untouched source texture. Mirrors
// shaders.ts's invQuarterTurn (same point-permutation math) and
// crop-math.ts's rotateCropRect90, which crop.rect is rotated by on click.
fn invQuarterTurn(uv: vec2<f32>, turns: i32) -> vec2<f32> {
  if (turns == 1) { return vec2<f32>(uv.y, 1.0 - uv.x); }
  if (turns == 2) { return vec2<f32>(1.0 - uv.x, 1.0 - uv.y); }
  if (turns == 3) { return vec2<f32>(1.0 - uv.y, uv.x); }
  return uv;
}

@fragment
fn fs_main(@builtin(position) fragPos: vec4<f32>, @location(0) vUV: vec2<f32>) -> @location(0) vec4<f32> {
  let uCropRect = u.d[0];
  let uDistortion = u.d[1].w;
  let uCA = vec2<f32>(u.d[3].z, u.d[3].w);
  let uDefringeAmount = u.d[4].x;
  let uLensVignette = vec2<f32>(u.d[4].y, u.d[4].z);
  let uSrcAspect = u.d[4].w;
  let uRotate90 = i32(u.d[5].x);

  // Full-frame uv from the absolute pixel: bit-identical whether this target is the whole frame or one tile.
  let uvWin = transformUV((fragPos.xy + u.d[6].xy) / u.d[6].zw);
  // The vertex stage flips V so WebGPU's uv-space has v=0 at the TOP (matching
  // display/screen space), so the source-Y maps straight through (no 1-v flip,
  // unlike the WebGL2 shader whose uv-space had v=0 at the bottom).
  let uvDisplay = vec2<f32>(
    uCropRect.x + uvWin.x * uCropRect.z,
    uCropRect.y + uvWin.y * uCropRect.w
  );
  // crop.rect is authored against the quarter-turned display, not the raw
  // source — undo the turn last so it lands on the real texture pixels.
  let uv = invQuarterTurn(uvDisplay, uRotate90);

  var c = uv - 0.5;
  c.x = c.x * uSrcAspect;
  let r2 = dot(c, c);
  let cd = c * (1.0 + uDistortion * 0.35 * r2);
  let cr = cd * (1.0 + uCA.x * 0.006 * r2);
  let cb = cd * (1.0 + uCA.y * 0.006 * r2);

  let uvG = vec2<f32>(cd.x / uSrcAspect, cd.y) + 0.5;
  let uvR = vec2<f32>(cr.x / uSrcAspect, cr.y) + 0.5;
  let uvB = vec2<f32>(cb.x / uSrcAspect, cb.y) + 0.5;

  if (uvG.x < 0.0 || uvG.x > 1.0 || uvG.y < 0.0 || uvG.y > 1.0) {
    return vec4<f32>(0.0);
  }
  // Tiled export uploads only the source region a tile needs: map full-source uv into it.
  let reg = u.d[7];
  let srcSize = vec2<f32>(u.d[5].y, u.d[5].z);
  let rr = textureSampleLevel(tex0, samp, (uvR * srcSize - reg.xy) / reg.zw, 0.0).r;
  let gg = textureSampleLevel(tex0, samp, (uvG * srcSize - reg.xy) / reg.zw, 0.0).g;
  let bb = textureSampleLevel(tex0, samp, (uvB * srcSize - reg.xy) / reg.zw, 0.0).b;
  var col = vec3<f32>(rr, gg, bb);

  if (uDefringeAmount > 0.0) {
    let purple = max(min(rr, bb) - gg, 0.0);
    let green = max(gg - max(rr, bb), 0.0);
    let fringe = clamp((purple + green) * 3.0, 0.0, 1.0);
    col = mix(col, vec3<f32>(lumaOf(col)), uDefringeAmount * fringe);
  }

  if (abs(uLensVignette.x) > 0.001) {
    var lp = (uvG - 0.5) * 2.0;
    lp.x = lp.x * uSrcAspect;
    let dd = length(lp) / max(length(vec2<f32>(uSrcAspect, 1.0)), EPS);
    let fall = smoothstep(0.15 + uLensVignette.y * 0.7, 1.0, dd);
    col = col * (1.0 + uLensVignette.x * fall);
  }

  return vec4<f32>(col, 1.0);
}
`

// ------------------------------------------------------------------ ADJUST
// Slots: 0=(wb.rgb,exposure) 1=(contrast,highlights,shadows,whites)
//        2=(blacks,vibrance,saturation,dehaze)
//        3=(monochrome,lutEnabled,lutIntensity,gradeBlending)
//        4=(gradeBalance,0,0,0) 5..12=uHSL[0..7]
//        13=gradeShadows 14=gradeMidtones 15=gradeHighlights 16=gradeLum (.w of 13-16 = Global rgb, lum)
export const MODULE_ADJUST =
  HEADER +
  /* wgsl */ `
struct U { d: array<vec4<f32>, ${ADJUST_UNIFORM_VEC4}> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex0: texture_2d<f32>;
@group(0) @binding(3) var lutTex: texture_3d<f32>;

const HUE_CENTERS = array<f32, 8>(0.0, 30.0, 60.0, 120.0, 180.0, 240.0, 280.0, 320.0);${PV2_ADJUST_WGSL}

fn hueWeight(hue: f32, center: f32) -> f32 {
  let dd = abs(fmod(hue - center + 180.0, 360.0) - 180.0);
  let width = 35.0;
  return exp(-(dd * dd) / (2.0 * width * width));
}

@fragment
fn fs_main(@location(0) vUV: vec2<f32>) -> @location(0) vec4<f32> {
  let uWBGains = u.d[0].xyz;
  let uExposure = u.d[0].w;
  let uContrast = u.d[1].x;
  let uHighlights = u.d[1].y;
  let uShadows = u.d[1].z;
  let uWhites = u.d[1].w;
  let uBlacks = u.d[2].x;
  let uVibrance = u.d[2].y;
  let uSaturation = u.d[2].z;
  let uDehaze = u.d[2].w;
  let uMonochrome = i32(u.d[3].x);
  let uLutEnabled = i32(u.d[3].y);
  let uLutIntensity = u.d[3].z;
  let uGradeBlending = u.d[3].w;
  let uGradeBalance = u.d[4].x;

  let src = textureSampleLevel(tex0, samp, vUV, 0.0);
  if (src.a < 0.001) { return src; }
  var lin = pv2Decode(src.rgb);
  lin = lin * uWBGains;
  lin = lin * exp2(uExposure);
  var v = pv2Output(lin);

  let luma = lumaOf(v);
  let hw = smoothstep(0.45, 0.95, luma);
  let sw = 1.0 - smoothstep(0.05, 0.55, luma);
  let ww = smoothstep(0.65, 1.0, luma);
  let bw = 1.0 - smoothstep(0.0, 0.35, luma);

  v = v + uHighlights * hw * 0.4 * (vec3<f32>(1.0) - v) * sign(uHighlights) * sign(uHighlights);
  v = clamp(v, vec3<f32>(0.0), vec3<f32>(1.5));
  v = v + uShadows * sw * 0.35 * (vec3<f32>(1.0) - v);
  v = v * (1.0 + uWhites * 0.3 * ww);
  v = v + uBlacks * bw * 0.3 * v;

  let k = uContrast * 0.9;
  let tc = clamp(v, vec3<f32>(0.0), vec3<f32>(1.0));
  let sCurve = tc + k * (tc - 0.5) * (1.0 - abs(2.0 * tc - 1.0)) * 1.3;
  v = sCurve;

  // Tone curve (ADR-0052): baked parametric -> RGB -> channel table, linear between samples.
  if (u.d[${ADJUST_CURVE_SLOT}].x > 0.5) {
    let tcv = clamp(v, vec3<f32>(0.0), vec3<f32>(1.0)) * f32(${CURVE_SAMPLES - 1});
    let i0 = min(vec3<i32>(floor(tcv)), vec3<i32>(${CURVE_SAMPLES - 2}));
    let fr = tcv - vec3<f32>(i0);
    v = vec3<f32>(
      mix(u.d[${ADJUST_CURVE_SLOT + 1} + i0.x].x, u.d[${ADJUST_CURVE_SLOT + 2} + i0.x].x, fr.x),
      mix(u.d[${ADJUST_CURVE_SLOT + 1} + i0.y].y, u.d[${ADJUST_CURVE_SLOT + 2} + i0.y].y, fr.y),
      mix(u.d[${ADJUST_CURVE_SLOT + 1} + i0.z].z, u.d[${ADJUST_CURVE_SLOT + 2} + i0.z].z, fr.z));
  }

  if (abs(uDehaze) > 0.001) {
    let dd = uDehaze * 0.25;
    v = clamp((v - vec3<f32>(0.95) * dd) / max(1.0 - dd, 0.05), vec3<f32>(-0.1), vec3<f32>(1.6));
    let dsat = 1.0 + uDehaze * 0.15;
    let l2 = lumaOf(v);
    v = mix(vec3<f32>(l2), v, dsat);
  }

  var hsl = rgb2hsl(clamp(v, vec3<f32>(0.0), vec3<f32>(1.0)));
  if (hsl.y > 0.01) {
    var hueShift = 0.0;
    var satScale = 0.0;
    var lumShift = 0.0;
    for (var i = 0; i < 8; i = i + 1) {
      let w = hueWeight(hsl.x, HUE_CENTERS[i]) * min(hsl.y * 4.0, 1.0);
      hueShift = hueShift + u.d[5 + i].x * 30.0 * w;
      satScale = satScale + u.d[5 + i].y * w;
      lumShift = lumShift + u.d[5 + i].z * w;
    }
    hsl.x = fmod(hsl.x + hueShift, 360.0);
    hsl.y = clamp(hsl.y * (1.0 + satScale), 0.0, 1.0);
    hsl.z = clamp(hsl.z + lumShift * 0.25 * hsl.z * (1.0 - hsl.z) * 4.0, 0.0, 1.0);
    v = hsl2rgb(hsl);
  }

  if (uMonochrome == 1) { v = vec3<f32>(lumaOf(v)); }

  let l3 = lumaOf(v);
  let satNow = length(v - vec3<f32>(l3));
  let vibWeight = 1.0 - clamp(satNow * 2.2, 0.0, 1.0);
  let hslv = rgb2hsl(clamp(v, vec3<f32>(0.0), vec3<f32>(1.0)));
  let skin = hueWeight(hslv.x, 35.0);
  let vib = uVibrance * vibWeight * (1.0 - skin * 0.7);
  v = mix(vec3<f32>(l3), v, 1.0 + vib * 1.2 + uSaturation);

  let lg = clamp(lumaOf(v), 0.0, 1.0);
  let balance = uGradeBalance * 0.3;
  let wShadow = 1.0 - smoothstep(0.15 + balance, 0.6 + balance, lg);
  let wHigh = smoothstep(0.4 + balance, 0.85 + balance, lg);
  let wMid = clamp(1.0 - wShadow - wHigh, 0.0, 1.0);
  let blend = 0.5 + uGradeBlending * 0.5;

  v = v + vec3<f32>(u.d[13].w, u.d[14].w, u.d[15].w) * 0.25 + u.d[13].xyz * wShadow * 0.25 * blend;
  v = v + u.d[14].xyz * wMid * 0.25 * blend;
  v = v + u.d[15].xyz * wHigh * 0.25 * blend;
  let gl = u.d[16].xyz;
  v = v * (1.0 + u.d[16].w * 0.15 + gl.x * wShadow * 0.25 + gl.y * wMid * 0.25 + gl.z * wHigh * 0.25);

  v = clamp(v, vec3<f32>(0.0), vec3<f32>(1.0));

  if (uLutEnabled == 1) {
    let lutted = textureSampleLevel(lutTex, samp, v, 0.0).rgb;
    v = mix(v, lutted, uLutIntensity);
  }

  return vec4<f32>(v, src.a);
}
`

// -------------------------------------------------------------------- MASK
// Slots: 0=(maskKind,invert,density,showOverlay) 1=uLinear 2=uRadial
//        3=(radialAngle,radialFeather,exposure,contrast)
//        4=(highlights,shadows,whites,blacks) 5=(temp,tint,saturation,clarity)
//        6=(refineExpand,refineSmooth,maskTexelX,maskTexelY) 7=tile (first pixel xy + full output size zw)
/**
 * Shared mask-coverage WGSL (maskValue + refine ring + componentCoverage), used
 * by both the mask-apply module and the coverage module. Both declare `u`, a
 * `samp`, and `maskTex` at binding 3, which is all these functions touch.
 */
const MASK_SHAPE_WGSL = /* wgsl */ `
fn maskValue(uv: vec2<f32>) -> f32 {
  let uMaskKind = i32(u.d[0].x);
  let uLinear = u.d[1];
  let uRadial = u.d[2];
  let uRadialParams = vec2<f32>(u.d[3].x, u.d[3].y);
  if (uMaskKind == 0) {
    return textureSampleLevel(maskTex, samp, uv, 0.0).r;
  }
  if (uMaskKind == 1) {
    let a = uLinear.xy;
    let b = uLinear.zw;
    let ab = b - a;
    let len2 = max(dot(ab, ab), EPS);
    let t = dot(uv - a, ab) / len2;
    return 1.0 - smoothstep(0.0, 1.0, t);
  }
  var d = uv - uRadial.xy;
  // uv is normalized independently per axis (u by width, v by height), so
  // rotating it directly would shear on a non-square target. Bring d into
  // isotropic (fraction-of-width) units before rotating, then convert back.
  let uMaskTexel = vec2<f32>(u.d[6].z, u.d[6].w);
  let aspect = uMaskTexel.y / uMaskTexel.x; // width / height
  d.y = d.y / aspect;
  let cs = cos(-uRadialParams.x);
  let sn = sin(-uRadialParams.x);
  d = vec2<f32>(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  d.y = d.y * aspect;
  d = d / max(uRadial.zw, vec2<f32>(EPS));
  let r = length(d);
  let feather = max(uRadialParams.y, 0.01);
  return 1.0 - smoothstep(1.0 - feather, 1.0 + feather * 0.3, r);
}

// Mask refinement (slot 6): dilate/erode (expand) + blur (smooth) the coverage.
fn refinedMask(uv: vec2<f32>) -> f32 {
  let uRefineExpand = u.d[6].x;
  let uRefineSmooth = u.d[6].y;
  let uMaskTexel = vec2<f32>(u.d[6].z, u.d[6].w);
  let m = maskValue(uv);
  if (abs(uRefineExpand) < 0.001 && uRefineSmooth < 0.001) { return m; }
  let radiusPx = max(abs(uRefineExpand), uRefineSmooth) * 40.0;
  let stp = uMaskTexel * radiusPx;
  var offs = array<vec2<f32>, 8>(
    vec2<f32>(1.0, 0.0), vec2<f32>(-1.0, 0.0), vec2<f32>(0.0, 1.0), vec2<f32>(0.0, -1.0),
    vec2<f32>(0.70711, 0.70711), vec2<f32>(-0.70711, 0.70711), vec2<f32>(0.70711, -0.70711), vec2<f32>(-0.70711, -0.70711)
  );
  var acc = m;
  var mn = m;
  var mx = m;
  for (var i = 0; i < 8; i = i + 1) {
    let s = maskValue(uv + offs[i] * stp);
    acc = acc + s;
    mn = min(mn, s);
    mx = max(mx, s);
  }
  let smoothed = acc / 9.0;
  var morphed = m;
  if (uRefineExpand > 0.0) { morphed = mx; } else if (uRefineExpand < 0.0) { morphed = mn; }
  var result = mix(m, morphed, abs(uRefineExpand));
  result = mix(result, smoothed, uRefineSmooth);
  return clamp(result, 0.0, 1.0);
}

// One component's own coverage (refine → invert → density).
fn componentCoverage(uv: vec2<f32>) -> f32 {
  let uInvert = i32(u.d[0].y);
  let uDensity = u.d[0].z;
  var m = refinedMask(uv);
  if (uInvert == 1) { m = 1.0 - m; }
  // Density is a ceiling, not a dimmer — see shaders.ts's componentCoverage.
  return min(m, uDensity);
}`

/**
 * Coverage pass: one component's coverage folded into the group's accumulated
 * coverage (binding 2 = prevCov) via fuzzy-set ops keyed by uCombineMode (d[0].w).
 */
export const MODULE_COVERAGE =
  HEADER +
  /* wgsl */ `
struct U { d: array<vec4<f32>, 8> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var prevCov: texture_2d<f32>;
@group(0) @binding(3) var maskTex: texture_2d<f32>;
${MASK_SHAPE_WGSL}
@fragment
fn fs_main(@builtin(position) fragPos: vec4<f32>, @location(0) vUV: vec2<f32>) -> @location(0) vec4<f32> {
  let uCombineMode = i32(u.d[0].w);
  let m = componentCoverage((fragPos.xy + u.d[7].xy) / u.d[7].zw);
  let prev = textureSampleLevel(prevCov, samp, vUV, 0.0).r;
  var c = m;
  if (uCombineMode == 1) { c = max(prev, m); }
  else if (uCombineMode == 2) { c = min(prev, 1.0 - m); }
  else if (uCombineMode == 3) { c = min(prev, m); }
  return vec4<f32>(c, c, c, 1.0);
}`

export const MODULE_MASK =
  HEADER +
  /* wgsl */ `
struct U { d: array<vec4<f32>, 8> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex0: texture_2d<f32>;
@group(0) @binding(3) var maskTex: texture_2d<f32>;
${MASK_SHAPE_WGSL}
@fragment
fn fs_main(@builtin(position) fragPos: vec4<f32>, @location(0) vUV: vec2<f32>) -> @location(0) vec4<f32> {
  let uMaskKind = i32(u.d[0].x);
  let uShowOverlay = i32(u.d[0].w);
  let uExposure = u.d[3].z;
  let uContrast = u.d[3].w;
  let uHighlights = u.d[4].x;
  let uShadows = u.d[4].y;
  let uWhites = u.d[4].z;
  let uBlacks = u.d[4].w;
  let uTemp = u.d[5].x;
  let uTint = u.d[5].y;
  let uSaturation = u.d[5].z;
  let uClarity = u.d[5].w;

  let src = textureSampleLevel(tex0, samp, vUV, 0.0);
  // Prebaked group coverage (uMaskKind==3) reads maskTex straight; a lone mask
  // computes its own coverage, identical to the pre-compound path.
  var m: f32;
  if (uMaskKind == 3) {
    m = textureSampleLevel(maskTex, samp, vUV, 0.0).r;
  } else {
    m = componentCoverage((fragPos.xy + u.d[7].xy) / u.d[7].zw);
  }

  if (uShowOverlay == 1) {
    return vec4<f32>(mix(src.rgb, vec3<f32>(1.0, 0.15, 0.15), m * 0.5), src.a);
  }
  if (m < 0.002) { return src; }

  var v = src.rgb;
  let warm = vec3<f32>(1.0 + uTemp * 0.25, 1.0, 1.0 - uTemp * 0.25);
  let tint = vec3<f32>(1.0 + uTint * 0.12, 1.0 - uTint * 0.18, 1.0 + uTint * 0.12);
  var lin = srgb2lin(max(v, vec3<f32>(0.0))) * warm * tint;
  lin = lin * exp2(uExposure);
  v = lin2srgb(lin);

  let luma = lumaOf(v);
  let hw = smoothstep(0.45, 0.95, luma);
  let sw = 1.0 - smoothstep(0.05, 0.55, luma);
  let ww = smoothstep(0.65, 1.0, luma);
  let bw = 1.0 - smoothstep(0.0, 0.35, luma);
  v = v + uHighlights * hw * 0.4 * (vec3<f32>(1.0) - v);
  v = v + uShadows * sw * 0.35 * (vec3<f32>(1.0) - v);
  v = v * (1.0 + uWhites * 0.3 * ww);
  v = v + uBlacks * bw * 0.3 * v;

  let k = uContrast * 0.9;
  let tc = clamp(v, vec3<f32>(0.0), vec3<f32>(1.0));
  v = tc + k * (tc - 0.5) * (1.0 - abs(2.0 * tc - 1.0)) * 1.3;

  let mw = 1.0 - abs(2.0 * clamp(lumaOf(v), 0.0, 1.0) - 1.0);
  v = v + uClarity * 0.3 * mw * (v - vec3<f32>(lumaOf(v)) * 0.5 - 0.25);

  let l2 = lumaOf(v);
  v = mix(vec3<f32>(l2), v, 1.0 + uSaturation);

  v = clamp(v, vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(mix(src.rgb, v, m), src.a);
}
`

// -------------------------------------------------------------------- BLUR
// Slots: 0=(dirX,dirY,detailScale,0). Scale 1 keeps the original 5-tap kernel; otherwise a true Gaussian (ADR-0049).
export const MODULE_BLUR =
  HEADER +
  /* wgsl */ `
struct U { d: array<vec4<f32>, 1> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex0: texture_2d<f32>;

@fragment
fn fs_main(@location(0) vUV: vec2<f32>) -> @location(0) vec4<f32> {
  let uDirection = vec2<f32>(u.d[0].x, u.d[0].y);
  let uScale = u.d[0].z;
  if (uScale == 1.0) {
    var weights = array<f32, 5>(0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
    var acc = textureSampleLevel(tex0, samp, vUV, 0.0).rgb * weights[0];
    for (var i = 1; i < 5; i = i + 1) {
      let off = uDirection * f32(i) * 1.5;
      acc = acc + textureSampleLevel(tex0, samp, vUV + off, 0.0).rgb * weights[i];
      acc = acc + textureSampleLevel(tex0, samp, vUV - off, 0.0).rgb * weights[i];
    }
    return vec4<f32>(acc, 1.0);
  }
  let sigma = ${BLUR_SIGMA_TEXELS.toFixed(3)} * uScale;
  let taps = min(i32(ceil(2.5 * sigma)), ${BLUR_MAX_TAPS});
  let k = -0.5 / (sigma * sigma);
  var acc = textureSampleLevel(tex0, samp, vUV, 0.0).rgb;
  var wsum = 1.0;
  for (var i = 1; i <= taps; i = i + 1) {
    let w = exp(k * f32(i * i));
    let off = uDirection * f32(i);
    acc = acc + (textureSampleLevel(tex0, samp, vUV + off, 0.0).rgb + textureSampleLevel(tex0, samp, vUV - off, 0.0).rgb) * w;
    wsum = wsum + 2.0 * w;
  }
  return vec4<f32>(acc / wsum, 1.0);
}
`

// ------------------------------------------------------------------ FINISH
// Slots: 0=(texelX,texelY,clarity,sharpenAmount)
//        1=(sharpenRadius,sharpenDetail,sharpenMasking,nrLum)
//        2=(nrLumDetail,nrLumContrast,nrColor,nrColorDetail)
//        3=uVignette(amount,midpoint,feather,roundness)
//        4=(grain.xyz,grainSeed) 5=(aspect of the full output,flipY,detailScale,0)
//        6=tile (first pixel xy + full output size zw) 7=(outputSharpen,outputRadius,0,0)
export const MODULE_FINISH =
  HEADER +
  /* wgsl */ `
struct U { d: array<vec4<f32>, 8> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex0: texture_2d<f32>;
@group(0) @binding(3) var blurTex: texture_2d<f32>;

// Unsharp delta: 4-neighbour Laplacian at radius output pixels, gated by edge strength.
fn sharpenDelta(t: texture_2d<f32>, uv: vec2<f32>, v: vec3<f32>, radius: f32, amount: f32, uTexel: vec2<f32>, detail: f32, masking: f32) -> vec3<f32> {
  let texel = uTexel * radius;
  let nb = textureSampleLevel(t, samp, uv + vec2<f32>(texel.x, 0.0), 0.0).rgb
         + textureSampleLevel(t, samp, uv - vec2<f32>(texel.x, 0.0), 0.0).rgb
         + textureSampleLevel(t, samp, uv + vec2<f32>(0.0, texel.y), 0.0).rgb
         + textureSampleLevel(t, samp, uv - vec2<f32>(0.0, texel.y), 0.0).rgb;
  let lap = v - nb * 0.25;
  let edgeMag = clamp(length(lap) * 6.0, 0.0, 1.0);
  let detailW = mix(smoothstep(0.12, 0.55, edgeMag), 1.0, detail);
  let maskW = mix(1.0, edgeMag, masking);
  return lap * amount * maskW * detailW;
}

@fragment
fn fs_main(@builtin(position) fragPos: vec4<f32>, @location(0) vUV: vec2<f32>) -> @location(0) vec4<f32> {
  let uTexel = vec2<f32>(u.d[0].x, u.d[0].y);
  let uClarity = u.d[0].z;
  let uSharpenAmount = u.d[0].w;
  let uSharpenRadius = u.d[1].x;
  let uSharpenDetail = u.d[1].y;
  let uSharpenMasking = u.d[1].z;
  let uNRLum = u.d[1].w;
  let uNRLumDetail = u.d[2].x;
  let uNRLumContrast = u.d[2].y;
  let uNRColor = u.d[2].z;
  let uNRColorDetail = u.d[2].w;
  let uVignette = u.d[3];
  let uGrain = u.d[4].xyz;
  let uGrainSeed = u.d[4].w;
  let uAspect = u.d[5].x;
  let uFlipY = i32(u.d[5].y);

  var uv = vUV;
  if (uFlipY == 1) { uv = vec2<f32>(vUV.x, 1.0 - vUV.y); }
  let src = textureSampleLevel(tex0, samp, uv, 0.0);
  var v = src.rgb;
  let blur = textureSampleLevel(blurTex, samp, uv, 0.0).rgb;

  if (uNRLum > 0.001 || uNRColor > 0.001) {
    let edge = length(v - blur);
    let lumaV = lumaOf(v);
    let lumaB = lumaOf(blur);
    let detailKeep = clamp(edge * 8.0 * (0.3 + uNRLumDetail), 0.0, 1.0);
    var newLuma = mix(lumaV, lumaB, uNRLum * (1.0 - detailKeep));
    if (uNRLumContrast > 0.001) {
      let expanded = lumaB + (newLuma - lumaB) * (1.0 + uNRLumContrast);
      newLuma = mix(newLuma, expanded, uNRLum);
    }
    var chroma = v - vec3<f32>(lumaV);
    let chromaB = blur - vec3<f32>(lumaB);
    let chromaEdge = length(chroma - chromaB);
    let colorKeep = clamp(chromaEdge * 8.0 * (0.3 + uNRColorDetail), 0.0, 1.0);
    chroma = mix(chroma, chromaB, uNRColor * (1.0 - colorKeep));
    v = vec3<f32>(newLuma) + chroma;
  }

  if (abs(uClarity) > 0.001) {
    let mw = 1.0 - abs(2.0 * clamp(lumaOf(v), 0.0, 1.0) - 1.0);
    v = v + (v - blur) * uClarity * 0.9 * mw;
  }

  let sharpBase = v;
  if (uSharpenAmount > 0.001) { v = v + sharpenDelta(tex0, uv, sharpBase, uSharpenRadius, uSharpenAmount, uTexel, uSharpenDetail, uSharpenMasking); }
  if (u.d[7].x > 0.001) { v = v + sharpenDelta(tex0, uv, sharpBase, u.d[7].y, u.d[7].x, uTexel, uSharpenDetail, uSharpenMasking); }

  if (abs(uVignette.x) > 0.001) {
    let roundness = clamp(uVignette.w, -1.0, 1.0);
    var p = ((fragPos.xy + u.d[6].xy) / u.d[6].zw - 0.5) * 2.0;
    p.x = p.x * mix(uAspect, 1.0, max(roundness, 0.0));
    let n = mix(2.0, 6.0, max(-roundness, 0.0));
    let dist = pow(pow(abs(p.x), n) + pow(abs(p.y), n), 1.0 / n);
    let mid = 0.2 + uVignette.y * 1.2;
    let feather = max(uVignette.z, 0.02) * 1.2;
    let fall = smoothstep(mid - feather, mid + feather, dist);
    v = v * (1.0 + uVignette.x * fall);
  }

  if (uGrain.x > 0.001) {
    let cell = mix(1.0, 4.0, uGrain.y) * u.d[5].z;
    // Absolute output pixel centre (exact in float), so a tile draws the same grain as the whole frame.
    let gp = (fragPos.xy + u.d[6].xy) / cell;
    let n1 = hash21(floor(gp) + uGrainSeed);
    let n2 = hash21(floor(gp * 0.5) + uGrainSeed * 1.7);
    let n = mix(n1, (n1 + n2) * 0.5, uGrain.z);
    let lw = 1.0 - abs(2.0 * clamp(lumaOf(v), 0.0, 1.0) - 1.0) * 0.5;
    v = v + (n - 0.5) * uGrain.x * 0.25 * lw;
  }

  return vec4<f32>(clamp(v, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
`

// -------------------------------------------------------------------- COPY
// Slots: 0=(flipY,0,0,0)
export const MODULE_COPY =
  HEADER +
  /* wgsl */ `
struct U { d: array<vec4<f32>, 1> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex0: texture_2d<f32>;

@fragment
fn fs_main(@location(0) vUV: vec2<f32>) -> @location(0) vec4<f32> {
  let uFlipY = i32(u.d[0].x);
  var uv = vUV;
  if (uFlipY == 1) { uv = vec2<f32>(vUV.x, 1.0 - vUV.y); }
  return textureSampleLevel(tex0, samp, uv, 0.0);
}
`
