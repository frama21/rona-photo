/**
 * AI mask generation (PRD FR-AI-002) — 100% on-device via ONNX Runtime Web.
 *
 * Three dedicated segmentation models (PyTorch → ONNX, MobileUNet):
 * - Subject:    `segment-subject.onnx`
 * - Background: `segment-background.onnx`  (its own model, not the subject inverted)
 * - Sky:        `segment-sky.onnx`  (falls back to a colour region-grow heuristic
 *               when the model isn't deployed yet)
 *
 * Each model takes a 256×256 RGB tensor in [0,1] (NCHW) and returns a single-
 * channel sigmoid mask [1,1,256,256]. Generated masks are rasterized to grayscale
 * PNGs in project storage and referenced by AIMask.bitmapRef.
 */
import { storage } from "@shared/api/storage"
import { uuid } from "@shared/lib/uuid"
import { createDefaultMaskAdjustments } from "@entities/adjustment"
import type { AIMask } from "@entities/mask"
import { aiSessions } from "@features/ai-enhance/api/ai-session"
import { useAppStore } from "@app/store"

const SUBJECT_MODEL = "segment-subject"
const BACKGROUND_MODEL = "segment-background"
const SKY_MODEL = "segment-sky"
const SEG_INPUT_SIZE = 256

const MODELS_BASE = (import.meta.env.VITE_MODELS_BASE_URL as string | undefined) ?? "/models/"

function makeCanvas(width: number, height: number): OffscreenCanvas {
  return new OffscreenCanvas(width, height)
}

/** True when /models/<name>.onnx answers a HEAD probe (used to pick model vs heuristic). */
async function modelDeployed(modelName: string): Promise<boolean> {
  try {
    const res = await fetch(`${MODELS_BASE}${modelName}.onnx`, { method: "HEAD" })
    return res.ok
  } catch {
    return false
  }
}

/** Resize + normalize a bitmap into a CHW float tensor in [0,1] (no ImageNet stats). */
function preprocess(bitmap: ImageBitmap, size: number): Float32Array {
  const canvas = makeCanvas(size, size)
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const out = new Float32Array(3 * size * size)
  const plane = size * size
  for (let i = 0; i < plane; i++) {
    const src = i * 4
    out[i] = data[src] / 255
    out[plane + i] = data[src + 1] / 255
    out[2 * plane + i] = data[src + 2] / 255
  }
  return out
}

/** Rasterizes a [0,1] sigmoid mask as grayscale, smoothly upscaled to image size. */
function maskMapToCanvas(
  map: Float32Array,
  mapSize: number,
  outWidth: number,
  outHeight: number
): OffscreenCanvas {
  const small = makeCanvas(mapSize, mapSize)
  const sctx = small.getContext("2d")!
  const imageData = sctx.createImageData(mapSize, mapSize)
  for (let i = 0; i < map.length; i++) {
    const v = Math.round(Math.min(1, Math.max(0, map[i])) * 255)
    imageData.data[i * 4] = v
    imageData.data[i * 4 + 1] = v
    imageData.data[i * 4 + 2] = v
    imageData.data[i * 4 + 3] = 255
  }
  sctx.putImageData(imageData, 0, 0)

  const out = makeCanvas(outWidth, outHeight)
  const octx = out.getContext("2d")!
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = "high"
  octx.drawImage(small, 0, 0, outWidth, outHeight)
  return out
}

async function saveMaskBitmap(canvas: OffscreenCanvas): Promise<string> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) throw new Error("No project open")
  const ref = `ai-mask-${uuid()}.png`
  const blob = await canvas.convertToBlob({ type: "image/png" })
  await storage.writeAsset(projectId, "masks", ref, blob)
  return ref
}

export async function loadMaskBitmap(bitmapRef: string): Promise<ImageBitmap | null> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null
  const blob = await storage.readAsset(projectId, "masks", bitmapRef)
  if (!blob) return null
  try {
    return await createImageBitmap(blob)
  } catch {
    return null
  }
}

function buildMask(
  kind: AIMask["kind"],
  name: string,
  bitmapRef: string,
  invert: boolean,
  existingCount: number
): AIMask {
  return {
    id: uuid(),
    name: `Mask ${existingCount + 1}: ${name}`,
    kind,
    enabled: true,
    invert,
    density: 100,
    refineExpand: 0,
    refineSmooth: 0,
    combineMode: "new",
    adjustments: createDefaultMaskAdjustments(),
    bitmapRef
  }
}

/** Runs a segmentation model on the working bitmap and returns a full-res mask canvas. */
async function inferMaskCanvas(bitmap: ImageBitmap, modelName: string): Promise<OffscreenCanvas> {
  const input = preprocess(bitmap, SEG_INPUT_SIZE)
  const tensor = await aiSessions.createTensor(input, [1, 3, SEG_INPUT_SIZE, SEG_INPUT_SIZE])
  const outputs = await aiSessions.run(modelName, tensor)
  const session = await aiSessions.loadModel(modelName)
  const first = outputs[session.outputNames[0]] // [1,1,256,256] sigmoid
  return maskMapToCanvas(first.data as Float32Array, SEG_INPUT_SIZE, bitmap.width, bitmap.height)
}

export interface GeneratedMask {
  mask: AIMask
  bitmap: ImageBitmap
}

/** Normalized [0,1] point the user clicked to pick which region to mask. */
export interface MaskPoint {
  x: number
  y: number
}

/**
 * Keeps only the connected region containing `point` (PRD FR-AI-002: the user
 * picks which subject/region gets masked when a photo has several). Runs a
 * flood fill over the thresholded probability map, then re-applies the original
 * soft values inside the kept region so edges stay feathered.
 */
function isolateRegionAtPoint(canvas: OffscreenCanvas, point: MaskPoint, threshold = 100): OffscreenCanvas {
  const w = canvas.width
  const h = canvas.height
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  const img = ctx.getImageData(0, 0, w, h)
  const { data } = img

  const sx = Math.round(Math.min(Math.max(point.x, 0), 1) * (w - 1))
  const sy = Math.round(Math.min(Math.max(point.y, 0), 1) * (h - 1))
  const startIdx = sy * w + sx

  // Clicking outside any detected region: keep the map as-is rather than
  // returning an empty mask the user cannot see.
  if (data[startIdx * 4] < threshold) return canvas

  const keep = new Uint8Array(w * h)
  const stack = [startIdx]
  keep[startIdx] = 1
  while (stack.length > 0) {
    const p = stack.pop()!
    const px = p % w
    const py = (p - px) / w
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ] as const) {
      const nx = px + dx
      const ny = py + dy
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
      const np = ny * w + nx
      if (keep[np] || data[np * 4] < threshold) continue
      keep[np] = 1
      stack.push(np)
    }
  }

  for (let i = 0; i < w * h; i++) {
    if (keep[i]) continue
    data[i * 4] = 0
    data[i * 4 + 1] = 0
    data[i * 4 + 2] = 0
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

export async function generateSubjectMask(
  bitmap: ImageBitmap,
  existingCount: number,
  asBackground = false,
  point?: MaskPoint
): Promise<GeneratedMask> {
  const status = useAppStore.getState().status
  const opId = `ai-mask-${Date.now()}`
  status.startOperation(opId, asBackground ? "Detecting background…" : "Detecting subject…")
  try {
    let canvas = await inferMaskCanvas(bitmap, asBackground ? BACKGROUND_MODEL : SUBJECT_MODEL)
    // A click means "this one" — keep only the region under the cursor. Only
    // meaningful for subject (multiple objects); the background model already
    // segments the whole background.
    if (point && !asBackground) canvas = isolateRegionAtPoint(canvas, point)
    const ref = await saveMaskBitmap(canvas)
    const mask = buildMask(
      asBackground ? "ai-background" : "ai-subject",
      asBackground ? "Background (AI)" : "Subject (AI)",
      ref,
      false,
      existingCount
    )
    const maskBitmap = await createImageBitmap(canvas)
    useAppStore.getState().status.completeOperation(opId)
    return { mask, bitmap: maskBitmap }
  } catch (err) {
    useAppStore.getState().status.failOperation(opId, (err as Error).message)
    throw err
  }
}

/**
 * Sky segmentation. Uses the `segment-sky` ONNX model when deployed; otherwise
 * falls back to a region-grow heuristic over smooth, sky-colored gradients so
 * the feature keeps working before the model is trained.
 */
export async function generateSkyMask(
  bitmap: ImageBitmap,
  existingCount: number,
  point?: MaskPoint
): Promise<GeneratedMask> {
  const status = useAppStore.getState().status
  const opId = `ai-sky-${Date.now()}`
  status.startOperation(opId, "Detecting sky…")
  try {
    // Preferred path: the trained ONNX sky model.
    if (await modelDeployed(SKY_MODEL)) {
      const canvas = await inferMaskCanvas(bitmap, SKY_MODEL)
      const ref = await saveMaskBitmap(canvas)
      const mask = buildMask("ai-sky", "Sky (AI)", ref, false, existingCount)
      const maskBitmap = await createImageBitmap(canvas)
      useAppStore.getState().status.completeOperation(opId)
      return { mask, bitmap: maskBitmap }
    }

    // Fallback heuristic (model not installed yet): region-grow over smooth,
    // sky-colored gradients, seeded from the clicked point or the top rows.
    const size = 256
    const aspect = bitmap.width / bitmap.height
    const w = aspect >= 1 ? size : Math.round(size * aspect)
    const h = aspect >= 1 ? Math.round(size / aspect) : size
    const canvas = makeCanvas(w, h)
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!
    ctx.drawImage(bitmap, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)

    const luma = (i: number) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]

    const seedIdx = point
      ? (Math.round(Math.min(Math.max(point.y, 0), 1) * (h - 1)) * w +
          Math.round(Math.min(Math.max(point.x, 0), 1) * (w - 1))) *
        4
      : -1
    const seed = seedIdx >= 0 ? [data[seedIdx], data[seedIdx + 1], data[seedIdx + 2]] : null

    const isRegionish = (i: number) => {
      if (seed) {
        const dr = data[i] - seed[0]
        const dg = data[i + 1] - seed[1]
        const db = data[i + 2] - seed[2]
        return Math.sqrt(dr * dr + dg * dg + db * db) < 70
      }
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const bluish = b >= r - 12 && b >= g - 12
      return luma(i) > 90 && bluish
    }

    const mask = new Uint8Array(w * h)
    const queue: number[] = []
    if (point) {
      const sx = Math.round(Math.min(Math.max(point.x, 0), 1) * (w - 1))
      const sy = Math.round(Math.min(Math.max(point.y, 0), 1) * (h - 1))
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = sx + dx
          const ny = sy + dy
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
          const p = ny * w + nx
          if (!mask[p]) {
            mask[p] = 255
            queue.push(p)
          }
        }
      }
    } else {
      for (let x = 0; x < w; x++) {
        for (let y = 0; y < Math.max(2, Math.round(h * 0.05)); y++) {
          const p = y * w + x
          if (isRegionish(p * 4) && !mask[p]) {
            mask[p] = 255
            queue.push(p)
          }
        }
      }
    }
    while (queue.length > 0) {
      const p = queue.pop()!
      const px = p % w
      const py = (p - px) / w
      const pl = luma(p * 4)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ] as const) {
        const nx = px + dx
        const ny = py + dy
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
        const np = ny * w + nx
        if (mask[np]) continue
        const ni = np * 4
        if (isRegionish(ni) && Math.abs(luma(ni) - pl) < 26) {
          mask[np] = 255
          queue.push(np)
        }
      }
    }

    const maskCanvas = makeCanvas(w, h)
    const mctx = maskCanvas.getContext("2d")!
    const maskData = mctx.createImageData(w, h)
    for (let i = 0; i < mask.length; i++) {
      const v = mask[i]
      maskData.data[i * 4] = v
      maskData.data[i * 4 + 1] = v
      maskData.data[i * 4 + 2] = v
      maskData.data[i * 4 + 3] = 255
    }
    mctx.putImageData(maskData, 0, 0)

    const out = makeCanvas(bitmap.width, bitmap.height)
    const octx = out.getContext("2d")!
    octx.filter = "blur(2px)"
    octx.imageSmoothingEnabled = true
    octx.imageSmoothingQuality = "high"
    octx.drawImage(maskCanvas, 0, 0, bitmap.width, bitmap.height)

    const ref = await saveMaskBitmap(out)
    const aiMask = buildMask("ai-sky", "Sky (AI)", ref, false, existingCount)
    const outBitmap = await createImageBitmap(out)
    useAppStore.getState().status.completeOperation(opId)
    return { mask: aiMask, bitmap: outBitmap }
  } catch (err) {
    useAppStore.getState().status.failOperation(opId, (err as Error).message)
    throw err
  }
}
