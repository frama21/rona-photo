/**
 * Where the build put each model: a hashed asset, fetched on first use. Never part of the JavaScript bundle or of the
 * PWA precache. Each address is written out in full, which is what makes a bundler emit the file.
 */
export const MODEL_URLS: Partial<Record<string, string>> = {
  "superres-x4": new URL("../models/superres-x4.onnx", import.meta.url).href,
  denoise: new URL("../models/denoise.onnx", import.meta.url).href,
  "picodet-s": new URL("../models/picodet-s.onnx", import.meta.url).href,
  u2netp: new URL("../models/u2netp.onnx", import.meta.url).href,
  "auto-enhance-cnn": new URL("../models/auto-enhance-cnn.onnx", import.meta.url).href
}
