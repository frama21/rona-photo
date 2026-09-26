/**
 * Golden-image harness (browser side). Loaded by harness.html through the Vite dev server so it can
 * use the real engine; the Playwright spec drives it via `window.golden`.
 * Everything is deterministic: procedural source image, fixed grain seed, fixed canvas size.
 */
import { createDefaultEditSettings } from "@/shared/entities/edit-settings"
import { createMask } from "@/shared/entities/masks"
import { createRenderer } from "@/core/render/services/renderer.service"
import type { Renderer } from "@/core/render/types/renderer.types"
import { croppedDimensions } from "@/core/render/helpers/crop-math.helper"
import { applyRetouch } from "@/core/render/helpers/retouch.helper"
import { parseCubeLUT } from "@/core/render/helpers/lut.helper"
import { CASES, type GoldenCase } from "./cases"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import { invertMat3, applyMat3 } from "@/core/color/helpers/raw-color.helper"
import { toHalf } from "@/core/color/helpers/raw-transfer.helper"
import { linearToDisplayRgba } from "@/core/color/helpers/linear-image.helper"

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
  renderer.render(settings, masks, { applyCrop: true, grainSeed: GRAIN_SEED })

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
 * The CPU display path (`linearToDisplayRgba`: default settings, LUMEN Color) of the synthetic PV2 source, for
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
    golden: { render: typeof render; diff: typeof diff; cpuPv2: typeof cpuPv2; ids: string[] }
  }
}
window.golden = { render, diff, cpuPv2, ids: CASES.map(c => c.id) }
document.title = "ready"
