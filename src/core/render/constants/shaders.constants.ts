/**
 * GLSL ES 3.0 shader sources for the RONA pipeline (TDD §5).
 * Pass order: GEOMETRY → ADJUST → per-mask ADJUST → BLUR(H/V, half-res) → FINISH.
 */
import { PV2_ADJUST_GLSL, PV2_DECODE_GLSL, PV2_ENCODE_GLSL } from "./pv2-shaders.constants"
import { COMMON } from "./shader-common.constants"
import { BLUR_MAX_TAPS, BLUR_SIGMA_TEXELS } from "./detail-scale.constants"
import { CURVE_SAMPLES } from "@/shared/entities/edit-settings/constants/tone-curve.constants"

export const VERT_QUAD = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUV;
void main() {
  vUV = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0); }`

/**
 * GEOMETRY pass: crop window, rotation, flip, perspective keystone,
 * manual lens distortion, chromatic aberration and defringe (PRD L3.4/L3.7).
 *
 * Distortion/CA are gated by lensProfile.enabled and defringe by
 * defringe.enabled on the CPU side: the renderer passes 0 for the relevant
 * uniforms when a switch is off, and 0 is the identity for all three.
 */
export const FRAG_GEOMETRY = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
in vec2 vUV;
out vec4 outColor;

uniform sampler2D uSource;
uniform vec4 uCropRect;      // x, y, w, h in [0,1] source space
uniform float uAngle;        // radians (geometry.rotate + crop.angle)
uniform vec2 uFlip;          // 1 or -1 per axis
uniform vec2 uPerspective;   // vertical, horizontal keystone [-1,1]
uniform vec2 uOffset;        // pan offset [-1,1]
uniform float uScale;        // 0.5..1.5
uniform float uAspectSqueeze;// [-1,1]
uniform float uDistortion;   // [-1,1] barrel/pincushion
uniform vec2 uCA;            // red, blue fringe scale [-1,1]
uniform float uDefringeAmount; // 0..1, 0 = off (identity)
uniform vec2 uLensVignette;  // amount [-1,1], midpoint 0..1 (lens falloff correction)
uniform float uSrcAspect;    // source width / height
uniform int uRotate90;       // 0..3 quarter-turns CW (geometry.rotate90 / 90)
uniform vec4 uTile;          // target's first pixel in the full output (xy) + full output size (zw)
uniform vec4 uSrcRegion;     // uploaded source region in source pixels: origin (xy) + size (zw)
uniform vec2 uSrcSize;       // full source size in pixels

vec2 transformUV(vec2 uv) {
  // Work in centered coordinates of the crop window
  vec2 p = uv - 0.5;

  // Post-crop zoom + pan (inverse: divide to zoom in)
  p /= max(uScale, 0.01);
  p -= uOffset * 0.5;

  // Aspect squeeze/stretch
  p.x *= 1.0 + uAspectSqueeze * 0.5;

  // Perspective keystone (vertical tilts x by y, horizontal tilts y by x)
  float wv = 1.0 + uPerspective.x * p.y * 1.2;
  float wh = 1.0 + uPerspective.y * p.x * 1.2;
  p.x /= max(wv, 0.1);
  p.y /= max(wh, 0.1);

  // Rotation (aspect-corrected so it stays rigid). Uses the *effective*
  // aspect — swapped when a hard quarter-turn is active — since the fine
  // straighten angle is calibrated to the photo as currently displayed.
  float effAspect = (uRotate90 == 1 || uRotate90 == 3) ? 1.0 / uSrcAspect : uSrcAspect;
  vec2 pa = vec2(p.x * effAspect, p.y);
  float cs = cos(uAngle), sn = sin(uAngle);
  pa = vec2(pa.x * cs - pa.y * sn, pa.x * sn + pa.y * cs);
  p = vec2(pa.x / effAspect, pa.y);

  // Flip
  p *= uFlip;

  return p + 0.5;
}

/**
 * Undoes a turns-step clockwise quarter-turn of the displayed frame, mapping
 * a point back to where it lives in the untouched source texture. Exact (no
 * interpolation) since it's a pure coordinate permutation — the inverse of
 * the same CW point map crop.rect is rotated by in crop-math.ts's
 * rotateCropRect90, (x,y) -> (1-y,x), verified corner-by-corner there.
 */
vec2 invQuarterTurn(vec2 uv, int turns) {
  if (turns == 1) return vec2(uv.y, 1.0 - uv.x);
  if (turns == 2) return vec2(1.0 - uv.x, 1.0 - uv.y);
  if (turns == 3) return vec2(1.0 - uv.y, uv.x);
  return uv;
}

void main() {
  // Full-frame uv from the absolute pixel: bit-identical whether this target is the whole frame or one tile.
  vec2 uvWin = transformUV((gl_FragCoord.xy + uTile.xy) / uTile.zw);
  // Map crop-window coords into the full *displayed* frame. The source
  // texture keeps native row order (t=0 = image top; UNPACK_FLIP_Y is ignored
  // for ImageBitmap uploads), while our output space has y=0 at the bottom —
  // so flip y during the mapping.
  vec2 uvDisplay = vec2(
    uCropRect.x + uvWin.x * uCropRect.z,
    uCropRect.y + (1.0 - uvWin.y) * uCropRect.w
  );
  // crop.rect is authored against the quarter-turned display, not the raw
  // source — undo the turn last so it lands on the real texture pixels.
  vec2 uv = invQuarterTurn(uvDisplay, uRotate90);

  // Manual lens distortion around the full-image center
  vec2 c = uv - 0.5;
  c.x *= uSrcAspect;
  float r2 = dot(c, c);
  vec2 cd = c * (1.0 + uDistortion * 0.35 * r2);

  // Chromatic aberration: scale R/B samples radially
  vec2 cr = cd * (1.0 + uCA.x * 0.006 * r2);
  vec2 cb = cd * (1.0 + uCA.y * 0.006 * r2);

  vec2 uvG = vec2(cd.x / uSrcAspect, cd.y) + 0.5;
  vec2 uvR = vec2(cr.x / uSrcAspect, cr.y) + 0.5;
  vec2 uvB = vec2(cb.x / uSrcAspect, cb.y) + 0.5;

  if (uvG.x < 0.0 || uvG.x > 1.0 || uvG.y < 0.0 || uvG.y > 1.0) {
    outColor = vec4(0.0);
    return;
  }
  // Tiled export uploads only the source region a tile needs: map full-source uv into it.
  float r = texture(uSource, (uvR * uSrcSize - uSrcRegion.xy) / uSrcRegion.zw).r;
  float g = texture(uSource, (uvG * uSrcSize - uSrcRegion.xy) / uSrcRegion.zw).g;
  float b = texture(uSource, (uvB * uSrcSize - uSrcRegion.xy) / uSrcRegion.zw).b;
  vec3 col = vec3(r, g, b);

  // --- Defringe: desaturate purple/green fringes toward luminance ---
  // Purple fringing = R and B both overshoot G; green fringing = G overshoots
  // both. Magnitude drives how far the pixel collapses to grey, so clean
  // (non-fringed) pixels are untouched and amount = 0 is the identity.
  if (uDefringeAmount > 0.0) {
    float purple = max(min(r, b) - g, 0.0);
    float green = max(g - max(r, b), 0.0);
    float fringe = clamp((purple + green) * 3.0, 0.0, 1.0);
    col = mix(col, vec3(lumaOf(col)), uDefringeAmount * fringe);
  }

  // --- Lens vignetting correction (PRD L3.4 Optics) ---
  // Lens falloff belongs to the *original* frame, so the gain is keyed to the
  // source position (uvG) rather than the crop window: a corner that was
  // darkened by the lens must be lifted by the same amount even after a crop
  // moves it to the middle of the output.
  if (abs(uLensVignette.x) > 0.001) {
    vec2 lp = (uvG - 0.5) * 2.0;
    lp.x *= uSrcAspect;
    float d = length(lp) / max(length(vec2(uSrcAspect, 1.0)), EPS);
    float fall = smoothstep(0.15 + uLensVignette.y * 0.7, 1.0, d);
    col *= 1.0 + uLensVignette.x * fall;
  }

  outColor = vec4(col, 1.0);
}`

/**
 * ADJUST pass: white balance, exposure, tone, presence, HSL mixer,
 * 3-way color grading, dehaze, monochrome, LUT (PRD L3.1/L3.2).
 */
export const FRAG_ADJUST = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler3D;
${COMMON}
in vec2 vUV;
out vec4 outColor;

uniform sampler2D uSource;
uniform vec3 uWBGains;
uniform float uExposure;     // EV
uniform float uContrast;     // [-1,1]
uniform float uHighlights;   // [-1,1]
uniform float uShadows;      // [-1,1]
uniform float uWhites;       // [-1,1]
uniform float uBlacks;       // [-1,1]
uniform float uVibrance;     // [-1,1]
uniform float uSaturation;   // [-1,1]
uniform float uDehaze;       // [-1,1]
uniform int uMonochrome;
// HSL mixer: 8 ranges × (hueShift[-1,1], satScale[-1,1], lumShift[-1,1])
uniform vec3 uHSL[8];
// Color grading: rgb tint (premultiplied by sat), w unused; lum shifts
uniform vec3 uGradeShadows;
uniform vec3 uGradeMidtones;
uniform vec3 uGradeHighlights;
uniform vec3 uGradeLum; uniform vec4 uGradeGlobal; // lum per zone; Global tint + lum (0.15: matched to Lightroom)
uniform float uGradeBlending;// 0..1
uniform float uGradeBalance; // [-1,1]
uniform int uLutEnabled;
uniform float uLutIntensity; // 0..1
uniform sampler3D uLut;
uniform int uCurveOn;        // tone curve (ADR-0052)
uniform vec4 uCurve[${CURVE_SAMPLES}]; // rgb per sample at i / (N - 1)${PV2_ADJUST_GLSL}

const float HUE_CENTERS[8] = float[8](0.0, 30.0, 60.0, 120.0, 180.0, 240.0, 280.0, 320.0);

float hueWeight(float hue, float center) {
  float d = abs(mod(hue - center + 180.0, 360.0) - 180.0);
  float width = 35.0;
  return exp(-(d * d) / (2.0 * width * width));
}

void main() {
  vec4 src = texture(uSource, vUV);
  if (src.a < 0.001) { outColor = src; return; }
  vec3 lin = ${PV2_DECODE_GLSL};

  // --- White balance & exposure (linear domain) ---
  lin *= uWBGains;
  lin *= exp2(uExposure);

  vec3 v = ${PV2_ENCODE_GLSL};

  // --- Tone: highlights / shadows / whites / blacks ---
  float luma = lumaOf(v);
  float hw = smoothstep(0.45, 0.95, luma);
  float sw = 1.0 - smoothstep(0.05, 0.55, luma);
  float ww = smoothstep(0.65, 1.0, luma);
  float bw = 1.0 - smoothstep(0.0, 0.35, luma);

  v += uHighlights * hw * 0.4 * (vec3(1.0) - v) * sign(uHighlights) * sign(uHighlights); // keep formula symmetric
  v = clamp(v, 0.0, 1.5);
  v += uShadows * sw * 0.35 * (vec3(1.0) - v);
  v *= 1.0 + uWhites * 0.3 * ww;
  v += uBlacks * bw * 0.3 * v;

  // --- Contrast: smooth S-curve around 0.5 ---
  float k = uContrast * 0.9;
  vec3 t = clamp(v, 0.0, 1.0);
  vec3 sCurve = t + k * (t - 0.5) * (1.0 - abs(2.0 * t - 1.0)) * 1.3;
  v = mix(v, sCurve, 1.0);

  // --- Tone curve: baked parametric -> RGB -> channel table, linear between samples ---
  if (uCurveOn == 1) {
    vec3 tc = clamp(v, 0.0, 1.0) * float(${CURVE_SAMPLES - 1});
    ivec3 i0 = min(ivec3(floor(tc)), ivec3(${CURVE_SAMPLES - 2}));
    vec3 f = tc - vec3(i0);
    v = vec3(
      mix(uCurve[i0.r].r, uCurve[i0.r + 1].r, f.r),
      mix(uCurve[i0.g].g, uCurve[i0.g + 1].g, f.g),
      mix(uCurve[i0.b].b, uCurve[i0.b + 1].b, f.b));
  }

  // --- Dehaze (approximate atmospheric removal) ---
  if (abs(uDehaze) > 0.001) {
    float d = uDehaze * 0.25;
    v = clamp((v - vec3(0.95) * d) / max(1.0 - d, 0.05), -0.1, 1.6);
    float dsat = 1.0 + uDehaze * 0.15;
    float l2 = lumaOf(v);
    v = mix(vec3(l2), v, dsat);
  }

  // --- HSL color mixer (8 ranges) ---
  vec3 hsl = rgb2hsl(clamp(v, 0.0, 1.0));
  if (hsl.y > 0.01) {
    float hueShift = 0.0;
    float satScale = 0.0;
    float lumShift = 0.0;
    for (int i = 0; i < 8; i++) {
      float w = hueWeight(hsl.x, HUE_CENTERS[i]) * min(hsl.y * 4.0, 1.0);
      hueShift += uHSL[i].x * 30.0 * w;
      satScale += uHSL[i].y * w;
      lumShift += uHSL[i].z * w;
    }
    hsl.x = mod(hsl.x + hueShift, 360.0);
    hsl.y = clamp(hsl.y * (1.0 + satScale), 0.0, 1.0);
    hsl.z = clamp(hsl.z + lumShift * 0.25 * hsl.z * (1.0 - hsl.z) * 4.0, 0.0, 1.0);
    v = hsl2rgb(hsl);
  }

  // --- Monochrome (B&W mix uses per-range lum via the HSL pass above) ---
  if (uMonochrome == 1) {
    v = vec3(lumaOf(v));
  }

  // --- Vibrance & saturation ---
  float l3 = lumaOf(v);
  float satNow = length(v - vec3(l3));
  float vibWeight = 1.0 - clamp(satNow * 2.2, 0.0, 1.0);
  // protect skin tones (hue ~ 20-50)
  vec3 hslv = rgb2hsl(clamp(v, 0.0, 1.0));
  float skin = hueWeight(hslv.x, 35.0);
  float vib = uVibrance * vibWeight * (1.0 - skin * 0.7);
  v = mix(vec3(l3), v, 1.0 + vib * 1.2 + uSaturation);

  // --- 3-way color grading ---
  float lg = clamp(lumaOf(v), 0.0, 1.0);
  float balance = uGradeBalance * 0.3;
  float wShadow = 1.0 - smoothstep(0.15 + balance, 0.6 + balance, lg);
  float wHigh = smoothstep(0.4 + balance, 0.85 + balance, lg);
  float wMid = clamp(1.0 - wShadow - wHigh, 0.0, 1.0);
  float blend = 0.5 + uGradeBlending * 0.5;

  v += uGradeGlobal.rgb * 0.25 + uGradeShadows * wShadow * 0.25 * blend;
  v += uGradeMidtones * wMid * 0.25 * blend;
  v += uGradeHighlights * wHigh * 0.25 * blend;
  v *= 1.0 + uGradeGlobal.w * 0.15 + uGradeLum.x * wShadow * 0.25 + uGradeLum.y * wMid * 0.25 + uGradeLum.z * wHigh * 0.25;

  v = clamp(v, 0.0, 1.0);

  // --- LUT ---
  if (uLutEnabled == 1) {
    vec3 lutted = texture(uLut, v).rgb;
    v = mix(v, lutted, uLutIntensity);
  }

  outColor = vec4(v, src.a);
}`

/**
 * MASK pass: applies local Light & Color adjustments weighted by a mask
 * (brush texture, or analytic linear/radial gradient) — PRD L3.5.
 */
/**
 * Shared mask-coverage GLSL — the shape uniforms + maskValue + refine ring,
 * used by both the mask-apply pass (FRAG_MASK) and the coverage pass
 * (FRAG_COVERAGE) so their coverage math can never drift apart.
 */
const MASK_SHAPE_GLSL = /* glsl */ `
uniform sampler2D uMaskTex;   // brush/AI masks, or prebaked group coverage (R channel)
uniform int uMaskKind;        // 0=brush/ai 1=linear 2=radial 3=prebaked coverage
uniform int uInvert;
uniform float uDensity;       // 0..1
uniform vec4 uLinear;         // x0,y0,x1,y1
uniform vec4 uRadial;         // cx,cy,rx,ry
uniform vec2 uRadialParams;   // angleRad, feather 0..1
uniform float uRefineExpand;  // [-1,1] dilate(+)/erode(-) the mask coverage
uniform float uRefineSmooth;  // [0,1] blur (soften) the mask coverage
uniform vec2 uMaskTexel;      // detailScale/width, detailScale/height of the full output (not the tile): refine radius scales with it
uniform vec4 uTile;           // target's first pixel in the full output (xy) + full output size (zw)

float maskValue(vec2 uv) {
  if (uMaskKind == 0) {
    return texture(uMaskTex, uv).r;
  }
  if (uMaskKind == 1) {
    vec2 a = uLinear.xy;
    vec2 b = uLinear.zw;
    vec2 ab = b - a;
    float len2 = max(dot(ab, ab), EPS);
    float t = dot(uv - a, ab) / len2;
    return 1.0 - smoothstep(0.0, 1.0, t);
  }
  // radial
  vec2 d = uv - uRadial.xy;
  // uv is normalized independently per axis (u by width, v by height), so
  // rotating it directly would shear on a non-square target. Bring d into
  // isotropic (fraction-of-width) units before rotating, then convert back.
  float aspect = uMaskTexel.y / uMaskTexel.x; // width / height
  d.y /= aspect;
  float cs = cos(-uRadialParams.x), sn = sin(-uRadialParams.x);
  d = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  d.y *= aspect;
  d /= max(uRadial.zw, vec2(EPS));
  float r = length(d);
  float feather = max(uRadialParams.y, 0.01);
  return 1.0 - smoothstep(1.0 - feather, 1.0 + feather * 0.3, r);
}

const vec2 REFINE_OFFSETS[8] = vec2[8](
  vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
  vec2(0.70711, 0.70711), vec2(-0.70711, 0.70711), vec2(0.70711, -0.70711), vec2(-0.70711, -0.70711)
);

// Mask refinement: dilate/erode (expand) and blur (smooth) the coverage by
// resampling maskValue over an 8-neighbour ring. Identity when both are 0.
float refinedMask(vec2 uv) {
  float m = maskValue(uv);
  if (abs(uRefineExpand) < 0.001 && uRefineSmooth < 0.001) return m;
  float radiusPx = max(abs(uRefineExpand), uRefineSmooth) * 40.0;
  vec2 stp = uMaskTexel * radiusPx;
  float acc = m, mn = m, mx = m;
  for (int i = 0; i < 8; i++) {
    float s = maskValue(uv + REFINE_OFFSETS[i] * stp);
    acc += s; mn = min(mn, s); mx = max(mx, s);
  }
  float smoothed = acc / 9.0;
  float morphed = uRefineExpand > 0.0 ? mx : (uRefineExpand < 0.0 ? mn : m);
  float result = mix(m, morphed, abs(uRefineExpand));
  result = mix(result, smoothed, uRefineSmooth);
  return clamp(result, 0.0, 1.0);
}

/** One component's own coverage (refine → invert → density). */
float componentCoverage(vec2 uv) {
  float m = refinedMask(uv);
  if (uInvert == 1) m = 1.0 - m;
  // Density is a ceiling, not a dimmer: it only pulls down coverage that's
  // already built up past it (e.g. from overlapping low-Flow brush passes),
  // matching Lightroom's Density semantics and this app's own mask panel
  // tooltip. A plain multiply would instead rescale every pixel, dimming
  // even lightly-painted areas nowhere near the cap.
  return min(m, uDensity);
}`

/**
 * Coverage pass: computes one component mask's coverage and folds it into the
 * group's accumulated coverage via fuzzy-set ops, writing a scalar (in RGB).
 */
export const FRAG_COVERAGE = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
in vec2 vUV;
out vec4 outColor;
${MASK_SHAPE_GLSL}
uniform sampler2D uPrevCoverage; // group coverage so far (R channel)
uniform int uCombineMode;        // 0=new 1=add 2=subtract 3=intersect

void main() {
  float m = componentCoverage((gl_FragCoord.xy + uTile.xy) / uTile.zw);
  float prev = texture(uPrevCoverage, vUV).r;
  float c;
  if (uCombineMode == 1) c = max(prev, m);          // add  (∪)
  else if (uCombineMode == 2) c = min(prev, 1.0 - m); // subtract (∖)
  else if (uCombineMode == 3) c = min(prev, m);     // intersect (∩)
  else c = m;                                        // new (base)
  outColor = vec4(c, c, c, 1.0);
}`

export const FRAG_MASK = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
in vec2 vUV;
out vec4 outColor;

uniform sampler2D uSource;
${MASK_SHAPE_GLSL}
uniform int uShowOverlay;     // tint the mask red for visualization

uniform float uExposure;
uniform float uContrast;
uniform float uHighlights;
uniform float uShadows;
uniform float uWhites;
uniform float uBlacks;
uniform float uTemp;          // [-1,1] relative
uniform float uTint;          // [-1,1]
uniform float uSaturation;    // [-1,1]
uniform float uClarity;       // [-1,1]

void main() {
  vec4 src = texture(uSource, vUV);
  // Prebaked group coverage (uMaskKind==3) is read straight from uMaskTex; a
  // lone mask uses its own coverage, identical to the pre-compound path.
  float m = uMaskKind == 3 ? texture(uMaskTex, vUV).r : componentCoverage((gl_FragCoord.xy + uTile.xy) / uTile.zw);

  if (uShowOverlay == 1) {
    outColor = vec4(mix(src.rgb, vec3(1.0, 0.15, 0.15), m * 0.5), src.a);
    return;
  }
  if (m < 0.002) { outColor = src; return; }

  vec3 v = src.rgb;

  // WB shift (relative): warm/cool + magenta/green
  vec3 warm = vec3(1.0 + uTemp * 0.25, 1.0, 1.0 - uTemp * 0.25);
  vec3 tint = vec3(1.0 + uTint * 0.12, 1.0 - uTint * 0.18, 1.0 + uTint * 0.12);
  vec3 lin = srgb2lin(max(v, 0.0)) * warm * tint;
  lin *= exp2(uExposure);
  v = lin2srgb(lin);

  float luma = lumaOf(v);
  float hw = smoothstep(0.45, 0.95, luma);
  float sw = 1.0 - smoothstep(0.05, 0.55, luma);
  float ww = smoothstep(0.65, 1.0, luma);
  float bw = 1.0 - smoothstep(0.0, 0.35, luma);
  v += uHighlights * hw * 0.4 * (vec3(1.0) - v);
  v += uShadows * sw * 0.35 * (vec3(1.0) - v);
  v *= 1.0 + uWhites * 0.3 * ww;
  v += uBlacks * bw * 0.3 * v;

  float k = uContrast * 0.9;
  vec3 t = clamp(v, 0.0, 1.0);
  v = t + k * (t - 0.5) * (1.0 - abs(2.0 * t - 1.0)) * 1.3;

  // Clarity approximation: midtone contrast
  float mw = 1.0 - abs(2.0 * clamp(lumaOf(v), 0.0, 1.0) - 1.0);
  v += uClarity * 0.3 * mw * (v - vec3(lumaOf(v)) * 0.5 - 0.25);

  float l2 = lumaOf(v);
  v = mix(vec3(l2), v, 1.0 + uSaturation);

  v = clamp(v, 0.0, 1.0);
  outColor = vec4(mix(src.rgb, v, m), src.a);
}`

/**
 * Separable gaussian blur, run twice (H then V) at half resolution. At scale 1 the original 5-tap kernel (exact, so
 * Develop is unchanged); otherwise a true Gaussian whose sigma and tap count grow with the detail scale (ADR-0049).
 */
export const FRAG_BLUR = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uSource;
uniform vec2 uDirection; // (1/w, 0) or (0, 1/h)
uniform float uScale;    // detail scale

void main() {
  if (uScale == 1.0) {
    float weights[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
    vec3 acc = texture(uSource, vUV).rgb * weights[0];
    for (int i = 1; i < 5; i++) {
      vec2 off = uDirection * float(i) * 1.5;
      acc += texture(uSource, vUV + off).rgb * weights[i];
      acc += texture(uSource, vUV - off).rgb * weights[i];
    }
    outColor = vec4(acc, 1.0);
  } else {
    float sigma = ${BLUR_SIGMA_TEXELS.toFixed(3)} * uScale;
    int taps = min(int(ceil(2.5 * sigma)), ${BLUR_MAX_TAPS});
    float k = -0.5 / (sigma * sigma);
    vec3 acc = texture(uSource, vUV).rgb;
    float wsum = 1.0;
    for (int i = 1; i <= ${BLUR_MAX_TAPS}; i++) {
      if (i > taps) break;
      float w = exp(k * float(i * i));
      vec2 off = uDirection * float(i);
      acc += (texture(uSource, vUV + off).rgb + texture(uSource, vUV - off).rgb) * w;
      wsum += 2.0 * w;
    }
    outColor = vec4(acc / wsum, 1.0);
  }
}`

/**
 * FINISH pass: clarity (via blur tex), sharpening, noise reduction,
 * vignette, grain (PRD L3.3), optional output flip for canvas orientation.
 */
export const FRAG_FINISH = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
in vec2 vUV;
out vec4 outColor;

uniform sampler2D uSource;
uniform sampler2D uBlur;
uniform vec2 uTexel;         // 1/width, 1/height
uniform float uClarity;      // [-1,1]
uniform float uSharpenAmount;// 0..1.5
uniform float uSharpenRadius;// 0.5..3.0
uniform float uSharpenDetail;// 0..1
uniform float uSharpenMasking; // 0..1
uniform float uOutSharpen;    // output sharpening amount; its own term, radius in output pixels
uniform float uOutRadius;
uniform float uDetailScale;   // grain cell scale (the other detail scales are folded into their uniforms)
uniform float uNRLum;        // 0..1
uniform float uNRLumDetail;  // 0..1
uniform float uNRLumContrast;// 0..1
uniform float uNRColor;      // 0..1
uniform float uNRColorDetail;// 0..1
uniform vec4 uVignette;      // amount, midpoint, feather, roundness [-1,1]
uniform vec3 uGrain;         // amount, size, roughness
uniform float uGrainSeed;
uniform float uAspect;        // full output width / height
uniform int uFlipY;
uniform vec4 uTile;           // target's first pixel in the full output (xy) + full output size (zw)

// Unsharp delta: 4-neighbour Laplacian at radius output pixels, gated by edge strength.
vec3 sharpenDelta(vec2 uv, vec3 v, float radius, float amount) {
  vec2 texel = uTexel * radius;
  vec3 nb = texture(uSource, uv + vec2(texel.x, 0.0)).rgb
          + texture(uSource, uv - vec2(texel.x, 0.0)).rgb
          + texture(uSource, uv + vec2(0.0, texel.y)).rgb
          + texture(uSource, uv - vec2(0.0, texel.y)).rgb;
  vec3 lap = v - nb * 0.25;
  float edgeMag = clamp(length(lap) * 6.0, 0.0, 1.0);
  // Detail = threshold between fine and coarse edges. At 0 only pronounced
  // edges are sharpened (halo-free); at 1 fine texture rides along too.
  float detailW = mix(smoothstep(0.12, 0.55, edgeMag), 1.0, uSharpenDetail);
  float maskW = mix(1.0, edgeMag, uSharpenMasking);
  return lap * amount * maskW * detailW;
}

void main() {
  vec2 uv = uFlipY == 1 ? vec2(vUV.x, 1.0 - vUV.y) : vUV;
  vec4 src = texture(uSource, uv);
  vec3 v = src.rgb;
  vec3 blur = texture(uBlur, uv).rgb;

  // --- Noise reduction: blend toward blur, preserving edges ---
  if (uNRLum > 0.001 || uNRColor > 0.001) {
    float edge = length(v - blur);
    float lumaV = lumaOf(v);
    float lumaB = lumaOf(blur);
    float detailKeep = clamp(edge * 8.0 * (0.3 + uNRLumDetail), 0.0, 1.0);
    float newLuma = mix(lumaV, lumaB, uNRLum * (1.0 - detailKeep));
    // Luminance Contrast: smoothing flattens local contrast, so re-expand what
    // survives around the blurred mean. Scaled by uNRLum — with NR off there is
    // nothing to preserve and this must stay the identity.
    if (uNRLumContrast > 0.001) {
      float expanded = lumaB + (newLuma - lumaB) * (1.0 + uNRLumContrast);
      newLuma = mix(newLuma, expanded, uNRLum);
    }
    vec3 chroma = v - vec3(lumaV);
    vec3 chromaB = blur - vec3(lumaB);
    // Colour Detail mirrors Luminance Detail: strong chroma edges (real colour
    // boundaries) resist the blend, flat chroma noise does not.
    float chromaEdge = length(chroma - chromaB);
    float colorKeep = clamp(chromaEdge * 8.0 * (0.3 + uNRColorDetail), 0.0, 1.0);
    chroma = mix(chroma, chromaB, uNRColor * (1.0 - colorKeep));
    v = vec3(newLuma) + chroma;
  }

  // --- Clarity: wide-radius unsharp on midtones ---
  if (abs(uClarity) > 0.001) {
    float mw = 1.0 - abs(2.0 * clamp(lumaOf(v), 0.0, 1.0) - 1.0);
    v += (v - blur) * uClarity * 0.9 * mw;
  }

  // --- Sharpening: small-radius unsharp with edge masking (the user's term, then output sharpening) ---
  vec3 sharpBase = v;
  if (uSharpenAmount > 0.001) v += sharpenDelta(uv, sharpBase, uSharpenRadius, uSharpenAmount);
  if (uOutSharpen > 0.001) v += sharpenDelta(uv, sharpBase, uOutRadius, uOutSharpen);

  // --- Vignette ---
  if (abs(uVignette.x) > 0.001) {
    // Roundness spans [-1,+1]. The positive half interpolates the ellipse
    // toward a true circle (ignoring frame aspect); the negative half raises
    // the Minkowski exponent so the falloff squares off into a rounded
    // rectangle that hugs the frame. Both halves meet at 0 = aspect ellipse.
    float roundness = clamp(uVignette.w, -1.0, 1.0);
    vec2 p = ((gl_FragCoord.xy + uTile.xy) / uTile.zw - 0.5) * 2.0;
    p.x *= mix(uAspect, 1.0, max(roundness, 0.0));
    float n = mix(2.0, 6.0, max(-roundness, 0.0));
    float dist = pow(pow(abs(p.x), n) + pow(abs(p.y), n), 1.0 / n);
    float mid = 0.2 + uVignette.y * 1.2;
    float feather = max(uVignette.z, 0.02) * 1.2;
    float fall = smoothstep(mid - feather, mid + feather, dist);
    v *= 1.0 + uVignette.x * fall;
  }

  // --- Film grain ---
  if (uGrain.x > 0.001) {
    float cell = mix(1.0, 4.0, uGrain.y) * uDetailScale;
    // Absolute output pixel centre (exact in float), so a tile draws the same grain as the whole frame.
    vec2 gp = (gl_FragCoord.xy + uTile.xy) / cell;
    float n1 = hash21(floor(gp) + uGrainSeed);
    float n2 = hash21(floor(gp * 0.5) + uGrainSeed * 1.7);
    float n = mix(n1, (n1 + n2) * 0.5, uGrain.z);
    float lw = 1.0 - abs(2.0 * clamp(lumaOf(v), 0.0, 1.0) - 1.0) * 0.5;
    v += (n - 0.5) * uGrain.x * 0.25 * lw;
  }

  outColor = vec4(clamp(v, 0.0, 1.0), src.a);
}`

/** Simple passthrough (used for before/after original view). */
export const FRAG_COPY = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uSource;
uniform int uFlipY;
void main() {
  vec2 uv = uFlipY == 1 ? vec2(vUV.x, 1.0 - vUV.y) : vUV;
  outColor = texture(uSource, uv);
}`
