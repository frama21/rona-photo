/** Shared WGSL helpers (colour transfer, HSL, hashing) prepended to every module. */
export const COMMON = /* wgsl */ `
const EPS: f32 = 1e-6;

fn fmod(x: f32, y: f32) -> f32 { return x - y * floor(x / y); } fn fmod3(x: vec3<f32>, y: f32) -> vec3<f32> { return x - y * floor(x / y); }

fn lumaOf(c: vec3<f32>) -> f32 { return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722)); }

fn srgb2lin(c: vec3<f32>) -> vec3<f32> {
  let lo = c <= vec3<f32>(0.04045);
  let a = c / 12.92;
  let b = pow((c + 0.055) / 1.055, vec3<f32>(2.4));
  return select(b, a, lo);
}

fn lin2srgb(cin: vec3<f32>) -> vec3<f32> {
  let c = max(cin, vec3<f32>(0.0));
  let lo = c <= vec3<f32>(0.0031308);
  let a = c * 12.92;
  let b = 1.055 * pow(c, vec3<f32>(1.0 / 2.4)) - 0.055;
  return select(b, a, lo);
}

fn rgb2hsl(c: vec3<f32>) -> vec3<f32> {
  let mx = max(c.r, max(c.g, c.b));
  let mn = min(c.r, min(c.g, c.b));
  let l = (mx + mn) * 0.5;
  if (mx - mn < EPS) { return vec3<f32>(0.0, 0.0, l); }
  let d = mx - mn;
  var s: f32;
  if (l > 0.5) { s = d / (2.0 - mx - mn); } else { s = d / (mx + mn); }
  var h: f32;
  if (mx == c.r) {
    h = fmod((c.g - c.b) / d + select(0.0, 6.0, c.g < c.b), 6.0);
  } else if (mx == c.g) {
    h = (c.b - c.r) / d + 2.0;
  } else {
    h = (c.r - c.g) / d + 4.0;
  }
  return vec3<f32>(h * 60.0, s, l);
}

fn hue2rgb(p: f32, q: f32, tin: f32) -> f32 {
  let t = fmod(tin, 1.0);
  if (t < 1.0 / 6.0) { return p + (q - p) * 6.0 * t; }
  if (t < 0.5) { return q; }
  if (t < 2.0 / 3.0) { return p + (q - p) * (2.0 / 3.0 - t) * 6.0; }
  return p;
}

fn hsl2rgb(hsl: vec3<f32>) -> vec3<f32> {
  let h = hsl.x / 360.0;
  let s = hsl.y;
  let l = hsl.z;
  if (s < EPS) { return vec3<f32>(l); }
  var q: f32;
  if (l < 0.5) { q = l * (1.0 + s); } else { q = l + s - l * s; }
  let p = 2.0 * l - q;
  return vec3<f32>(hue2rgb(p, q, h + 1.0 / 3.0), hue2rgb(p, q, h), hue2rgb(p, q, h - 1.0 / 3.0));
}

fn hash21(pin: vec2<f32>) -> f32 {
  var p = fract(pin * vec2<f32>(123.34, 456.21));
  p = p + vec2<f32>(dot(p, p + 45.32));
  return fract(p.x * p.y);
}
`
