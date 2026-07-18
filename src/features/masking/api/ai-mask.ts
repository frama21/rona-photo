/**
 * AI mask generation (PRD FR-AI-002, Phase 3).
 * - Subject: U²-Net (u2netp, Apache-2.0) salient-object segmentation via ONNX.
 * - Background: the subject mask inverted (no extra inference).
 * - Sky: gradient/color region-growing heuristic (a dedicated sky model can
 *   replace this by dropping sky.onnx into /models/ — see docs).
 * Generated masks are rasterized to grayscale PNGs in project storage and
 * referenced by AIMask.bitmapRef.
 */
import { storage } from "@shared/api/storage"
import { uuid } from "@shared/lib/uuid"
import { createDefaultMaskAdjustments } from "@entities/adjustment"
import type { AIMask } from "@entities/mask"
import { aiSessions } from "@features/ai-enhance/api/ai-session"
import { useAppStore } from "@app/store"

const SUBJECT_MODEL = "u2netp"
const SUBJECT_INPUT_SIZE = 320

function makeCanvas(width: number, height: number): OffscreenCanvas {
  return new OffscreenCanvas(width, height)
}

/** Resize + normalize a bitmap into a CHW float tensor (ImageNet stats). */
function preprocess(bitmap: ImageBitmap, size: number): Float32Array {
  const canvas = makeCanvas(size, size)
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const out = new Float32Array(3 * size * size)
  const mean = [0.485, 0.456, 0.406]
  const std = [0.229, 0.224, 0.225]
  const plane = size * size
  // u2net normalizes by the per-image max value (rembg convention)
  let maxVal = 1
  for (let i = 0; i < data.length; i += 4) {
    maxVal = Math.max(maxVal, data[i], data[i + 1], data[i + 2])
  }
  for (let i = 0; i < plane; i++) {
    const src = i * 4
    out[i] = (data[src] / maxVal - mean[0]) / std[0]
    out[plane + i] = (data[src + 1] / maxVal - mean[1]) / std[1]
    out[2 * plane + i] = (data[src + 2] / maxVal - mean[2]) / std[2]
  }
  return out
}

/** Min-max normalizes a probability map and rasterizes it as grayscale. */
function maskMapToCanvas(
  map: Float32Array,
  mapSize: number,
  outWidth: number,
  outHeight: number
): OffscreenCanvas {
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < map.length; i++) {
    if (map[i] < min) min = map[i]
    if (map[i] > max) max = map[i]
  }
  const range = Math.max(max - min, 1e-6)

  const small = makeCanvas(mapSize, mapSize)
  const sctx = small.getContext("2d")!
  const imageData = sctx.createImageData(mapSize, mapSize)
  for (let i = 0; i < map.length; i++) {
    const v = Math.round(((map[i] - min) / range) * 255)
    imageData.data[i * 4] = v
    imageData.data[i * 4 + 1] = v
    imageData.data[i * 4 + 2] = v
    imageData.data[i * 4 + 3] = 255
  }
  sctx.putImageData(imageData, 0, 0)

  // Smooth upscale to image dimensions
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

/** Runs U²-Net subject segmentation on the working bitmap. */
async function inferSubjectCanvas(bitmap: ImageBitmap): Promise<OffscreenCanvas> {
  const input = preprocess(bitmap, SUBJECT_INPUT_SIZE)
  const tensor = await aiSessions.createTensor(input, [1, 3, SUBJECT_INPUT_SIZE, SUBJECT_INPUT_SIZE])
  const outputs = await aiSessions.run(SUBJECT_MODEL, tensor)
  const session = await aiSessions.loadModel(SUBJECT_MODEL)
  // First output is the fused saliency map d0: [1,1,320,320]
  const first = outputs[session.outputNames[0]]
  return maskMapToCanvas(first.data as Float32Array, SUBJECT_INPUT_SIZE, bitmap.width, bitmap.height)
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

function invertCanvas(canvas: OffscreenCanvas): OffscreenCanvas {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = 255 - img.data[i]
    img.data[i + 1] = 255 - img.data[i + 1]
    img.data[i + 2] = 255 - img.data[i + 2]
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
    let canvas = await inferSubjectCanvas(bitmap)
    // A click means "this one" — keep only the region under the cursor.
    // For background, the click marks the SUBJECT to exclude, so isolate the
    // region first and invert the map instead of relying on the mask's invert
    // flag (which would otherwise flip the whole multi-subject map).
    if (point) {
      canvas = isolateRegionAtPoint(canvas, point)
      if (asBackground) canvas = invertCanvas(canvas)
    }
    const ref = await saveMaskBitmap(canvas)
    const mask = buildMask(
      asBackground ? "ai-background" : "ai-subject",
      asBackground ? "Background (AI)" : "Subject (AI)",
      ref,
      // Point-picked background is already inverted in the bitmap above
      asBackground && !point,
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
 * Sky segmentation heuristic: region-grow over smooth, sky-colored gradients,
 * seeded either from the clicked point or (without one) from the top rows.
 * Replace with an ONNX model when available.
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
    const size = 256
    const aspect = bitmap.width / bitmap.height
    const w = aspect >= 1 ? size : Math.round(size * aspect)
    const h = aspect >= 1 ? Math.round(size / aspect) : size
    const canvas = makeCanvas(w, h)
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!
    ctx.drawImage(bitmap, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)

    const luma = (i: number) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]

    // Without a click we look for sky-like pixels (bright & bluish). With a
    // click the USER decides what counts as the region, so we grow by color
    // similarity to the seed instead — that lets it pick a wall, water, a
    // grey overcast sky, anything they point at.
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
      // bright & bluish, or bright & near-neutral (overcast / sunset glow)
      const bluish = b >= r - 12 && b >= g - 12
      return luma(i) > 90 && bluish
    }

    // BFS region grow with local smoothness check. Seeds: the clicked point
    // (so the user picks the region) or the top rows when no point is given.
    const mask = new Uint8Array(w * h)
    const queue: number[] = []
    if (point) {
      const sx = Math.round(Math.min(Math.max(point.x, 0), 1) * (w - 1))
      const sy = Math.round(Math.min(Math.max(point.y, 0), 1) * (h - 1))
      // Seed a small disc so a single odd pixel can't strand the fill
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

    // Rasterize with slight blur for soft edges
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
