/**
 * AI mask generation (PRD FR-AI-002, Phase 3).
 * Subject / Background run a fully-automatic, two-stage pipeline: PicoDet-S
 * (PP-PicoDet, Apache-2.0) detects a person and returns a bounding box, then
 * U²-Net (u2netp, Apache-2.0) segments just that cropped region — or, when no
 * person is detected, the whole photo — into a subject/background mask. No
 * click is needed; this replaces the click-to-pick TinySAM flow used
 * previously. "Background" is just the same subject mask inverted.
 * Generated masks are rasterized to grayscale PNGs in project storage and
 * referenced by AIMask.bitmapRef.
 */
import { storage } from "@shared/api/storage"
import { uuid } from "@shared/lib/uuid"
import { createDefaultMaskAdjustments } from "@engine/domain/edit-settings"
import type { AIMask } from "@engine/domain/masks"
import { aiSessions } from "@features/ai-enhance/api/ai-session"
import { useAppStore } from "@app/store"

const DETECTOR_MODEL = "picodet-s"
const SEGMENTER_MODEL = "u2netp"
const DETECTOR_INPUT_SIZE = 320
const SEGMENTER_INPUT_SIZE = 320
const PERSON_CLASS_ID = 0
const DETECTOR_CONF_THRESHOLD = 0.5
// PicoDet-S's own preprocessing convention: plain resize (no letterbox) +
// ImageNet mean/std in 0-255 space, RGB order.
const DETECTOR_MEAN = [123.675, 116.28, 103.53]
const DETECTOR_STD = [58.395, 57.12, 57.375]
// Widen a detected box before segmenting it: a tight person bbox often clips
// outstretched hands, hair or feet that U²-Net would otherwise pick up fine.
const BBOX_PADDING_RATIO = 0.15

function makeCanvas(width: number, height: number): OffscreenCanvas {
  return new OffscreenCanvas(width, height)
}

/** Resizes a source straight to `size`×`size` (no letterbox) and reads back raw RGBA. */
function drawToSquare(source: ImageBitmap | OffscreenCanvas, size: number): Uint8ClampedArray {
  const canvas = makeCanvas(size, size)
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

function preprocessForDetector(bitmap: ImageBitmap): Float32Array {
  const data = drawToSquare(bitmap, DETECTOR_INPUT_SIZE)
  const plane = DETECTOR_INPUT_SIZE * DETECTOR_INPUT_SIZE
  const out = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++) {
    const src = i * 4
    out[i] = (data[src] - DETECTOR_MEAN[0]) / DETECTOR_STD[0]
    out[plane + i] = (data[src + 1] - DETECTOR_MEAN[1]) / DETECTOR_STD[1]
    out[2 * plane + i] = (data[src + 2] - DETECTOR_MEAN[2]) / DETECTOR_STD[2]
  }
  return out
}

interface Detection {
  x1: number
  y1: number
  x2: number
  y2: number
}

/**
 * Runs PicoDet-S and returns the highest-confidence person (COCO class 0)
 * above the confidence threshold, in the bitmap's own pixel space — or null
 * if none was found, so the caller can fall back to the whole photo.
 */
async function detectPerson(bitmap: ImageBitmap): Promise<Detection | null> {
  const pixels = preprocessForDetector(bitmap)
  const [imageTensor, scaleFactorTensor] = await Promise.all([
    aiSessions.createTensor(pixels, [1, 3, DETECTOR_INPUT_SIZE, DETECTOR_INPUT_SIZE]),
    // PaddleDetection's own [resizeH/origH, resizeW/origW] convention — the
    // model rescales its predicted boxes back to original pixels using this.
    aiSessions.createTensor(
      new Float32Array([DETECTOR_INPUT_SIZE / bitmap.height, DETECTOR_INPUT_SIZE / bitmap.width]),
      [1, 2]
    )
  ])

  const session = await aiSessions.loadModel(DETECTOR_MODEL, "PicoDet")
  const outputs = await session.run({ image: imageTensor, scale_factor: scaleFactorTensor })
  const data = outputs[session.outputNames[0]].data as Float32Array
  // The graph's declared output shape is a static upper bound the export
  // doesn't honor at runtime (always padded to a fixed keep_top_k) — derive
  // the real row count from the buffer instead of trusting declared dims.
  const rows = data.length / 6

  let best: Detection | null = null
  let bestScore = DETECTOR_CONF_THRESHOLD
  for (let i = 0; i < rows; i++) {
    const base = i * 6
    const classId = data[base]
    const score = data[base + 1]
    if (classId === PERSON_CLASS_ID && score > bestScore) {
      bestScore = score
      best = {
        x1: Math.max(0, data[base + 2]),
        y1: Math.max(0, data[base + 3]),
        x2: Math.min(bitmap.width, data[base + 4]),
        y2: Math.min(bitmap.height, data[base + 5])
      }
    }
  }
  return best
}

function padDetection(box: Detection, width: number, height: number): Detection {
  const padX = (box.x2 - box.x1) * BBOX_PADDING_RATIO
  const padY = (box.y2 - box.y1) * BBOX_PADDING_RATIO
  return {
    x1: Math.max(0, Math.round(box.x1 - padX)),
    y1: Math.max(0, Math.round(box.y1 - padY)),
    x2: Math.min(width, Math.round(box.x2 + padX)),
    y2: Math.min(height, Math.round(box.y2 + padY))
  }
}

/** Resize + normalize a source into a CHW tensor for U²-Net (ImageNet stats over per-image-max-scaled pixels — the rembg convention). */
function preprocessForSegmenter(source: ImageBitmap | OffscreenCanvas, size: number): Float32Array {
  const data = drawToSquare(source, size)
  const mean = [0.485, 0.456, 0.406]
  const std = [0.229, 0.224, 0.225]
  const plane = size * size
  const out = new Float32Array(3 * plane)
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

/** Runs U²-Net on `source` and returns a soft, continuous coverage canvas (min-max normalized, not thresholded) at `outWidth`×`outHeight`. */
async function segment(
  source: ImageBitmap | OffscreenCanvas,
  outWidth: number,
  outHeight: number
): Promise<OffscreenCanvas> {
  const input = preprocessForSegmenter(source, SEGMENTER_INPUT_SIZE)
  const tensor = await aiSessions.createTensor(input, [1, 3, SEGMENTER_INPUT_SIZE, SEGMENTER_INPUT_SIZE])
  const outputs = await aiSessions.run(SEGMENTER_MODEL, tensor)
  const session = await aiSessions.loadModel(SEGMENTER_MODEL)
  // Fused saliency map d0: [1,1,320,320]
  const map = outputs[session.outputNames[0]].data as Float32Array

  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < map.length; i++) {
    if (map[i] < min) min = map[i]
    if (map[i] > max) max = map[i]
  }
  const range = Math.max(max - min, 1e-6)

  // Kept as a soft, continuous coverage map (min-max normalized, not
  // thresholded to binary): U²-Net is a saliency model, not a dedicated
  // person-segmenter, so on subjects with mixed contrast against their
  // background (e.g. a pale hijab that partly blends into a dark backdrop)
  // its confidence genuinely varies across the subject instead of being
  // uniformly high. A hard >0.5 cutoff turns that gradation into a hard,
  // visibly-wrong edge that amputates the low-confidence-but-real parts of
  // the subject; keeping it soft — matching this model's original (pre-AI
  // model swap) integration in this codebase — lets those regions come
  // through as partial coverage instead of being thrown away outright.
  const small = makeCanvas(SEGMENTER_INPUT_SIZE, SEGMENTER_INPUT_SIZE)
  const sctx = small.getContext("2d")!
  const imageData = sctx.createImageData(SEGMENTER_INPUT_SIZE, SEGMENTER_INPUT_SIZE)
  for (let i = 0; i < map.length; i++) {
    const v = Math.round(((map[i] - min) / range) * 255)
    imageData.data[i * 4] = v
    imageData.data[i * 4 + 1] = v
    imageData.data[i * 4 + 2] = v
    imageData.data[i * 4 + 3] = 255
  }
  sctx.putImageData(imageData, 0, 0)

  // Smooth upscale back to full crop resolution.
  const out = makeCanvas(outWidth, outHeight)
  const octx = out.getContext("2d")!
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = "high"
  octx.drawImage(small, 0, 0, outWidth, outHeight)
  return out
}

/**
 * Detects a person via PicoDet-S, then segments just that (padded) region
 * with U²-Net; falls back to segmenting the whole photo when no person is
 * found.
 */
async function inferSubjectCanvas(bitmap: ImageBitmap): Promise<OffscreenCanvas> {
  const detection = await detectPerson(bitmap)
  if (!detection) {
    return segment(bitmap, bitmap.width, bitmap.height)
  }
  const box = padDetection(detection, bitmap.width, bitmap.height)
  const cropW = box.x2 - box.x1
  const cropH = box.y2 - box.y1
  if (cropW <= 0 || cropH <= 0) {
    return segment(bitmap, bitmap.width, bitmap.height)
  }

  const crop = makeCanvas(cropW, cropH)
  crop.getContext("2d")!.drawImage(bitmap, box.x1, box.y1, cropW, cropH, 0, 0, cropW, cropH)
  const cropMask = await segment(crop, cropW, cropH)

  // Everywhere outside the detected region has no coverage.
  const full = makeCanvas(bitmap.width, bitmap.height)
  full.getContext("2d")!.drawImage(cropMask, box.x1, box.y1)
  return full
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

function buildMask(kind: AIMask["kind"], name: string, bitmapRef: string, existingCount: number): AIMask {
  return {
    id: uuid(),
    name: `Mask ${existingCount + 1}: ${name}`,
    kind,
    enabled: true,
    invert: false, // background is already inverted into the bitmap itself, see below
    density: 100,
    refineExpand: 0,
    refineSmooth: 0,
    combineMode: "new",
    adjustments: createDefaultMaskAdjustments(),
    bitmapRef
  }
}

export interface GeneratedMask {
  mask: AIMask
  bitmap: ImageBitmap
}

export async function generateSubjectMask(
  bitmap: ImageBitmap,
  existingCount: number,
  asBackground: boolean
): Promise<GeneratedMask> {
  const status = useAppStore.getState().status
  const opId = `ai-mask-${Date.now()}`
  status.startOperation(opId, asBackground ? "Detecting background…" : "Detecting subject…")
  try {
    let canvas = await inferSubjectCanvas(bitmap)
    if (asBackground) canvas = invertCanvas(canvas)
    const ref = await saveMaskBitmap(canvas)
    const mask = buildMask(
      asBackground ? "ai-background" : "ai-subject",
      asBackground ? "Background (AI)" : "Subject (AI)",
      ref,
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
