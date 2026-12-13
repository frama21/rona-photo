/**
 * Golden-image harness (browser side). Loaded by harness.html through the Vite dev server so it can
 * use the real engine; the Playwright spec drives it via `window.golden`.
 * Everything is deterministic: procedural source image, fixed grain seed, fixed canvas size.
 */
import { createDefaultEditSettings } from "@/shared/entities/edit-settings"
import { createMask } from "@/shared/entities/masks"
import { createRenderer } from "@/core/render/services/renderer.service"
import type { Renderer } from "@/core/render/types/renderer.types"
import { croppedDimensions } from "@/core/render/helpers/crop-math.helpers"
import { applyRetouch } from "@/core/render/helpers/retouch.helpers"
import { parseCubeLUT } from "@/core/render/helpers/lut.helpers"
import { CASES, type GoldenCase } from "./cases"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import { invertMat3, applyMat3 } from "@/core/color/helpers/raw-color.helpers"
import { toHalf } from "@/core/color/helpers/raw-transfer.helpers"
import { linearToDisplayRgba } from "@/core/color/helpers/linear-image.helpers"
import { SourceTileCache, memoryTileBacking } from "@/core/export/services/source-tile-cache.service"
import { bakeRetouchIntoCache } from "@/core/export/services/retouch-bake.service"
import { createTileRenderer } from "@/core/export/services/tile-renderer.service"
import { renderTiled } from "@/core/export/services/tiled-render.service"
import { computeHaloPx } from "@/core/export/helpers/halo.helpers"
import { createJpegEncoder } from "@/core/codecs/encode/services/streaming-jpeg.service"
import { memorySink } from "@/core/storage/services/byte-sink.service"

const W = 480
const H = 320
const GRAIN_SEED = 1234

/** Integer-only PRNG so the "noise" patch is identical on every machine. */
function lcg(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 24
}

/** Hue sweep, grey ramp, skin/sky/foliage patches, fine checker, hard edges and a noise patch. */
function makeSource(): OffscreenCanvas {
  const c = new OffscreenCanvas(W, H)
  const ctx = c.getContext("2d")!
  const img = ctx.createImageData(W, H)
  const rnd = lcg(42)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      let r: number, g: number, b: number
      if (y < 100) {
        // saturated hue sweep, brightness falls with y
        const h = (x / W) * 6,
          k = Math.floor(h),
          f = h - k
        const v = 255 - y,
          q = v * (1 - f),
          t = v * f
        ;[r, g, b] = [
          [v, t, 0],
          [q, v, 0],
          [0, v, t],
          [0, q, v],
          [t, 0, v],
          [v, 0, q]
        ][k % 6]
      } else if (y < 140) {
        r = g = b = Math.round((x / (W - 1)) * 255) // grey ramp
      } else if (y < 240) {
        const patch = Math.floor(x / 80)
        ;[r, g, b] = [
          [224, 172, 148],
          [96, 138, 200],
          [70, 130, 60],
          [200, 190, 60],
          [130, 60, 140],
          [30, 30, 30]
        ][patch]
        if (patch === 5 && (x + y) % 2 === 0) [r, g, b] = [225, 225, 225] // checker
      } else if (y < 290) {
        const v = x > 160 && x < 320 ? 40 + (Math.floor(x / 20) % 2) * 170 : 128 // bars + edge
        r = g = b = v
      } else {
        const n = rnd() // noise strip
        r = 110 + (n >> 2)
        g = 110 + (rnd() >> 2)
        b = 110 + (rnd() >> 2)
      }
      img.data.set([r, g, b, 255], i)
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

/** A real camera matrix (Canon EOS 550D rgb_cam), so the PV2 cases exercise a non-identity input transform. */
const CAM_TO_SRGB = [1.87498, -0.99471, 0.11973, -0.23613, 1.77762, -0.5415, -0.02016, -0.46781, 1.48797] as const

/**
 * The procedural source as a PV2 linear RAW: sRGB decoded to linear, halved (the +1 EV baseline brings it back),
 * the top hue sweep pushed 1.5 EV over white to exercise the profile shoulder, then mapped into camera RGB through
 * the inverse matrix. Deterministic: pure arithmetic on the procedural pixels.
 * @returns The linear image.
 */
function makeLinearSource(): LinearImage {
  const px = makeSource().getContext("2d")!.getImageData(0, 0, W, H).data
  const toCam = invertMat3(CAM_TO_SRGB)!
  const dec = (v: number) => (v <= 0.04045 * 255 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  const data = new Uint16Array(W * H * 4)
  for (let p = 0; p < W * H; p++) {
    const hot = Math.floor(p / W) < 50 ? 2 ** 1.5 : 1
    const cam = applyMat3(
      toCam,
      dec(px[p * 4]) * 0.5 * hot,
      dec(px[p * 4 + 1]) * 0.5 * hot,
      dec(px[p * 4 + 2]) * 0.5 * hot
    )
    data.set(
      [toHalf(Math.max(cam[0], 0)), toHalf(Math.max(cam[1], 0)), toHalf(Math.max(cam[2], 0)), 0x3c00],
      p * 4
    )
  }
  return {
    kind: "linear",
    width: W,
    height: H,
    data,
    color: { camToSrgb: CAM_TO_SRGB, asShotKelvin: 5000, asShotTint: 0, baselineExposure: 1 }
  }
}

/** Warm-shift n³ .cube so the LUT path has something visible to do. */
function makeCube(n: number): string {
  const lines = [`LUT_3D_SIZE ${n}`]
  for (let b = 0; b < n; b++)
    for (let g = 0; g < n; g++)
      for (let r = 0; r < n; r++) {
        const [R, G, B] = [r, g, b].map(v => v / (n - 1))
        lines.push([Math.min(1, R * 1.08), G, B * 0.9].map(v => v.toFixed(5)).join(" "))
      }
  return lines.join("\n")
}

function merge<T>(base: T, over: unknown): T {
  if (
    over === null ||
    typeof over !== "object" ||
    Array.isArray(over) ||
    typeof base !== "object" ||
    base === null ||
    Array.isArray(base)
  )
    return (over === undefined ? base : over) as T
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [k, v] of Object.entries(over)) out[k] = merge(out[k], v)
  return out as T
}

function buildMasks(spec: GoldenCase) {
  const masks: ReturnType<typeof createMask>[] = []
  for (const [i, m] of (spec.masks ?? []).entries()) {
    const kind = m.kind === "ai-subject" ? "linear" : m.kind
    const base = createMask(kind, masks, `mask-${i}`) as unknown as Record<string, unknown>
    const built = merge(base, { ...(m.props ?? {}), kind: m.kind, adjustments: m.adjustments ?? {} })
    masks.push(built as never)
  }
  return masks
}

/** Radial coverage blob stored in the RED channel, like the real AI mask bitmaps. */
function makeAiMaskBitmap(): OffscreenCanvas {
  const c = new OffscreenCanvas(W, H)
  const ctx = c.getContext("2d")!
  const g = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 140)
  g.addColorStop(0, "rgb(255,255,255)")
  g.addColorStop(1, "rgb(0,0,0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  return c
}

async function png(canvas: OffscreenCanvas | HTMLCanvasElement): Promise<string> {
  const blob = await (canvas instanceof OffscreenCanvas
    ? canvas.convertToBlob({ type: "image/png" })
    : new Promise<Blob>(res => (canvas as HTMLCanvasElement).toBlob(b => res(b!), "image/png")))
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let s = ""
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

async function pixels(b64: string): Promise<ImageData> {
  const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))
  const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }))
  const c = new OffscreenCanvas(bmp.width, bmp.height)
  const ctx = c.getContext("2d")!
  ctx.drawImage(bmp, 0, 0)
  return ctx.getImageData(0, 0, bmp.width, bmp.height)
}

async function render(caseId: string, backend: "webgl2" | "webgpu") {
  const spec = CASES.find(c => c.id === caseId)
  if (!spec) throw new Error(`unknown case ${caseId}`)
  // Decoded from an encoded blob, exactly how the real decoders create the ImageBitmap they hand to the renderer.
  const source = await createImageBitmap(await makeSource().convertToBlob({ type: "image/png" }))
  const settings = merge(createDefaultEditSettings(), spec.settings ?? {})
  const masks = buildMasks(spec)
  const dims = croppedDimensions(W, H, settings, true)

  const canvas = document.getElementById("c") as HTMLCanvasElement
  const fresh = canvas.cloneNode() as HTMLCanvasElement // a canvas can only ever hold one context type
  canvas.replaceWith(fresh)
  fresh.id = "c"
  fresh.width = dims.width
  fresh.height = dims.height

  const renderer: Renderer | null = await createRenderer(fresh, backend)
  if (!renderer || renderer.backend !== backend) {
    renderer?.dispose()
    return { unavailable: true as const, got: renderer?.backend ?? null }
  }
  let prepared = applyRetouch(source, settings.retouch)
  // SwiftShader cannot upload a canvas-backed source to WebGPU (frame stays black on this software
  // stack; real GPUs accept it). Re-decode the retouched canvas so the engine sees a plain ImageBitmap.
  if (prepared !== source)
    prepared = await createImageBitmap(await (prepared as OffscreenCanvas).convertToBlob({ type: "image/png" }))
  renderer.setImage(spec.linear ? makeLinearSource() : prepared)
  if (spec.lut) renderer.setLUT(parseCubeLUT(makeCube(typeof spec.lut === "number" ? spec.lut : 16)))
  for (const m of masks)
    if (m.kind.startsWith("ai-"))
      renderer.setMaskBitmap(
        m.id,
        await createImageBitmap(await makeAiMaskBitmap().convertToBlob({ type: "image/png" }))
      )
  renderer.render(settings, masks, { applyCrop: true, grainSeed: GRAIN_SEED, detailScale: spec.detailScale ?? 1 })

  const snap = await renderer.snapshot()
  renderer.dispose()
  if (!snap) throw new Error("snapshot failed")
  const out = new OffscreenCanvas(snap.width, snap.height)
  out.getContext("2d")!.drawImage(snap, 0, 0)
  // Mean of all channels: lets the spec refuse an all-black frame (a failed GPU upload must never become a "golden").
  const px = out.getContext("2d")!.getImageData(0, 0, out.width, out.height).data
  let sum = 0
  for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2]
  const mean = sum / (px.length / 4) / 3
  return { unavailable: false as const, png: await png(out), width: snap.width, height: snap.height, mean }
}

/**
 * The same case through the tiled export pipeline (ADR-0026): source into a tile cache, retouch baked into the cache,
 * then band-by-band tiles of `tileSize` px with the job's halo, assembled back into one image. Compared against the
 * whole-frame `render` of the same case, which is the reference and exists only here, in tests.
 * @param caseId - The golden case.
 * @param backend - The GPU backend.
 * @param tileSize - Tile edge (deliberately odd sizes cut through masks, spots and gradients).
 * @param bandHeight - Rows per band.
 * @returns The PNG and size, or unavailable.
 */
async function renderTiledCase(caseId: string, backend: "webgl2" | "webgpu", tileSize: number, bandHeight = 48) {
  const spec = CASES.find(c => c.id === caseId)
  if (!spec) throw new Error(`unknown case ${caseId}`)
  const settings = merge(createDefaultEditSettings(), spec.settings ?? {})
  const masks = buildMasks(spec)
  const dims = croppedDimensions(W, H, settings, true)
  const linear = spec.linear ? makeLinearSource() : null
  const bpp = linear ? 8 : 4
  const cache = new SourceTileCache(W, H, bpp, memoryTileBacking())
  await cache.writeImage(
    linear
      ? new Uint8Array(linear.data.buffer)
      : new Uint8Array(makeSource().getContext("2d")!.getImageData(0, 0, W, H).data.buffer)
  )
  await bakeRetouchIntoCache(cache, settings.retouch, linear?.color)
  const aiMaskBitmaps = []
  for (const m of masks)
    if (m.kind.startsWith("ai-"))
      aiMaskBitmaps.push({
        id: m.id,
        bitmap: await createImageBitmap(await makeAiMaskBitmap().convertToBlob({ type: "image/png" }))
      })
  const setup = {
    sourceKind: linear ? ("linear" as const) : ("rgba8" as const),
    color: linear?.color,
    lut: spec.lut ? parseCubeLUT(makeCube(typeof spec.lut === "number" ? spec.lut : 16)) : null,
    aiMaskBitmaps
  }
  // A case's detail scale is reproduced in tiles through the original's long edge: s = W / fullLongEdge (ADR-0049).
  const renderer = await createTileRenderer(backend, setup, {
    outputSharpen: 0,
    fullLongEdge: spec.detailScale ? W / spec.detailScale : undefined
  })
  if (!renderer) return { unavailable: true as const, got: null }
  const out = new OffscreenCanvas(dims.width, dims.height)
  const ctx = out.getContext("2d")!
  const done = await renderTiled(
    {
      cache,
      settings,
      masks,
      grainSeed: GRAIN_SEED,
      outputWidth: dims.width,
      outputHeight: dims.height,
      tileSize,
      bandHeight,
      haloPx: computeHaloPx(settings, spec.detailScale ?? 1),
      bitDepth: 8,
      maxTextureSize: 4096,
      onBand: async (rows, y, count) => {
        const px = new Uint8ClampedArray(rows.length)
        px.set(rows)
        ctx.putImageData(new ImageData(px, dims.width, count), 0, y)
      },
      recover: async () => null
    },
    renderer
  )
  done.dispose()
  await cache.dispose()
  return { unavailable: false as const, png: await png(out), width: dims.width, height: dims.height }
}

/**
 * Streaming JPEG (libjpeg-turbo WASM) against the browser's canvas encoder it replaces: the golden source encoded
 * both ways at the same quality, decoded back by the browser. Returns sizes and each decode's error vs the source.
 * @param quality - JPEG quality 1–100.
 * @returns Byte sizes and mean/max absolute error (0–255) of both encoders.
 */
async function jpegCalibration(quality: number) {
  const src = makeSource()
  const px = src.getContext("2d")!.getImageData(0, 0, W, H).data
  const enc = createJpegEncoder(memorySink(1 << 26, "image/jpeg"))
  await enc.begin({ width: W, height: H, ppi: 0, bitDepth: 8, quality })
  for (let y = 0; y < H; y += 16) {
    const rows = Math.min(16, H - y)
    await enc.writeRows(new Uint8Array(px.buffer, y * W * 4, rows * W * 4), rows)
  }
  const ours = await enc.finish()
  const canvas = await src.convertToBlob({ type: "image/jpeg", quality: quality / 100 })
  const error = async (blob: Blob) => {
    const bmp = await createImageBitmap(blob)
    const c = new OffscreenCanvas(W, H)
    c.getContext("2d")!.drawImage(bmp, 0, 0)
    const back = c.getContext("2d")!.getImageData(0, 0, W, H).data
    let sum = 0
    let max = 0
    for (let i = 0; i < back.length; i += 4)
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(back[i + k] - px[i + k])
        sum += d
        max = Math.max(max, d)
      }
    return { mean: sum / (W * H * 3), max, width: bmp.width, height: bmp.height }
  }
  return { oursBytes: ours.size, canvasBytes: canvas.size, ours: await error(ours), canvas: await error(canvas) }
}

/**
 * CIEDE2000 colour difference between two PNGs (sRGB, D65): max and mean over all pixels.
 * @param a - First PNG, base64.
 * @param b - Second PNG, base64.
 * @returns Max and mean ΔE2000, or a size mismatch.
 */
async function deltaE(a: string, b: string) {
  const [A, B] = await Promise.all([pixels(a), pixels(b)])
  if (A.width !== B.width || A.height !== B.height)
    return { sizeMismatch: true as const, max: 100, mean: 100, maxBeyondLsb: 100, maxAbs: 255, worst: null }
  const lin = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const lab = (r: number, g: number, bl: number): [number, number, number] => {
    const [R, G, Bl] = [lin(r), lin(g), lin(bl)]
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116)
    const x = f((0.4124564 * R + 0.3575761 * G + 0.1804375 * Bl) / 0.95047)
    const y = f(0.2126729 * R + 0.7151522 * G + 0.072175 * Bl)
    const z = f((0.0193339 * R + 0.119192 * G + 0.9503041 * Bl) / 1.08883)
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
  }
  const rad = Math.PI / 180
  const de2000 = ([L1, a1, b1]: number[], [L2, a2, b2]: number[]) => {
    const C1 = Math.hypot(a1, b1)
    const C2 = Math.hypot(a2, b2)
    const Cb = (C1 + C2) / 2
    const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)))
    const a1p = (1 + G) * a1
    const a2p = (1 + G) * a2
    const C1p = Math.hypot(a1p, b1)
    const C2p = Math.hypot(a2p, b2)
    const h = (bb: number, ap: number) => (bb === 0 && ap === 0 ? 0 : (Math.atan2(bb, ap) / rad + 360) % 360)
    const h1 = h(b1, a1p)
    const h2 = h(b2, a2p)
    const dL = L2 - L1
    const dC = C2p - C1p
    let dh = 0
    if (C1p * C2p !== 0) dh = Math.abs(h2 - h1) <= 180 ? h2 - h1 : h2 - h1 > 180 ? h2 - h1 - 360 : h2 - h1 + 360
    const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad)
    const Lb = (L1 + L2) / 2
    const Cbp = (C1p + C2p) / 2
    let hb = h1 + h2
    if (C1p * C2p !== 0)
      hb = Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2
    const T =
      1 -
      0.17 * Math.cos((hb - 30) * rad) +
      0.24 * Math.cos(2 * hb * rad) +
      0.32 * Math.cos((3 * hb + 6) * rad) -
      0.2 * Math.cos((4 * hb - 63) * rad)
    const SL = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2)
    const SC = 1 + 0.045 * Cbp
    const SH = 1 + 0.015 * Cbp * T
    const RT =
      -2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hb - 275) / 25) ** 2)) * rad)
    return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH))
  }
  let max = 0
  let sum = 0
  let at = 0
  // ΔE of pixels that differ by more than one 8-bit step in some channel: a lone ±1 LSB rounding flip is
  // quantisation, not a seam, yet in dark greys it alone is worth ΔE ≈ 1.2.
  let maxBeyondLsb = 0
  let maxAbs = 0
  const n = A.data.length / 4
  for (let i = 0; i < A.data.length; i += 4) {
    const d = de2000(lab(A.data[i], A.data[i + 1], A.data[i + 2]), lab(B.data[i], B.data[i + 1], B.data[i + 2]))
    if (d > max) [max, at] = [d, i / 4]
    sum += d
    const abs = Math.max(...[0, 1, 2].map(k => Math.abs(A.data[i + k] - B.data[i + k])))
    maxAbs = Math.max(maxAbs, abs)
    if (abs > 1) maxBeyondLsb = Math.max(maxBeyondLsb, d)
  }
  const rgb = (P: ImageData) => Array.from(P.data.subarray(at * 4, at * 4 + 3))
  return {
    sizeMismatch: false as const,
    max,
    mean: sum / n,
    maxBeyondLsb,
    maxAbs,
    /** Where the worst pixel is and its two values, for diagnosing seams. */
    worst: { x: at % A.width, y: Math.floor(at / A.width), a: rgb(A), b: rgb(B) }
  }
}

/**
 * The CPU display path (`linearToDisplayRgba`: default settings, RONA Color) of the synthetic PV2 source, for
 * backend parity (ADR-0024).
 * @returns The PNG as base64.
 */
async function cpuPv2() {
  const lin = makeLinearSource()
  const c = new OffscreenCanvas(W, H)
  c.getContext("2d")!.putImageData(new ImageData(linearToDisplayRgba(lin), W, H), 0, 0)
  return png(c)
}

/** Per-channel max and mean absolute difference (0..255) between two PNGs. */
async function diff(a: string, b: string) {
  const [A, B] = await Promise.all([pixels(a), pixels(b)])
  if (A.width !== B.width || A.height !== B.height)
    return { sizeMismatch: true as const, maxAbs: 255, meanAbs: 255, over2: 1 }
  let max = 0,
    sum = 0,
    over = 0
  const n = A.data.length / 4
  for (let i = 0; i < A.data.length; i += 4) {
    let px = 0
    for (let k = 0; k < 3; k++) {
      const d = Math.abs(A.data[i + k] - B.data[i + k])
      px = Math.max(px, d)
      sum += d
      if (d > max) max = d
    }
    if (px > 2) over++
  }
  return { sizeMismatch: false as const, maxAbs: max, meanAbs: sum / (n * 3), over2: over / n }
}

declare global {
  interface Window {
    golden: {
      render: typeof render
      renderTiled: typeof renderTiledCase
      diff: typeof diff
      deltaE: typeof deltaE
      jpegCalibration: typeof jpegCalibration
      cpuPv2: typeof cpuPv2
      ids: string[]
    }
  }
}
window.golden = {
  render,
  renderTiled: renderTiledCase,
  diff,
  deltaE,
  jpegCalibration,
  cpuPv2,
  ids: CASES.map(c => c.id)
}
document.title = "ready"
