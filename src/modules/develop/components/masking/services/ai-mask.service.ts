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
import { storage } from "@/core/storage/services/storage.service"
import { uuid } from "@/shared/helpers/uuid.helper"
import { createDefaultMaskAdjustments } from "@/shared/entities/edit-settings"
import type { AIMask } from "@/shared/entities/masks"
import { aiSessions } from "@/core/ai/services/ai-session.service"
import { useAppStore } from "@/app/stores"
import { errorMessage } from "@/core/helpers/error-message.helper"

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

/**
 * Resizes a source straight to `size`×`size` (no letterbox) and reads back raw RGBA.
 * @param source - The image.
 * @param size - The square's side.
 * @returns RGBA pixels.
 */
function drawToSquare(source: ImageBitmap | OffscreenCanvas, size: number): Uint8ClampedArray {
  const canvas = new OffscreenCanvas(size, size)
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

/**
 * The PicoDet-S input tensor: the photo resized to the detector's square, CHW, 0-1.
 * @param bitmap - The photo.
 * @returns The tensor data.
 */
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
 * @param bitmap - The photo.
 * @returns The person's box, or null.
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

/**
 * Enlarges a detection box by a margin, clamped to the photo.
 * @param box - The detected box.
 * @param width - Photo width.
 * @param height - Photo height.
 * @returns The padded box.
 */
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

/**
 * Resize + normalize a source into a CHW tensor for U²-Net (ImageNet stats over per-image-max-scaled pixels — the rembg convention).
 * @param source - The image or crop.
 * @param size - The model's input size.
 * @returns The tensor data.
 */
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

/**
 * Runs U²-Net on `source` and returns a soft, continuous coverage canvas (min-max normalized, not thresholded) at `outWidth`×`outHeight`.
 * @param source - The image or crop.
 * @param outWidth - Output width.
 * @param outHeight - Output height.
 * @returns The coverage canvas.
 */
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
  const small = new OffscreenCanvas(SEGMENTER_INPUT_SIZE, SEGMENTER_INPUT_SIZE)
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
  const out = new OffscreenCanvas(outWidth, outHeight)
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
 * @param bitmap - The photo.
 * @returns The subject coverage at the photo's size.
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

  const crop = new OffscreenCanvas(cropW, cropH)
  crop.getContext("2d")!.drawImage(bitmap, box.x1, box.y1, cropW, cropH, 0, 0, cropW, cropH)
  const cropMask = await segment(crop, cropW, cropH)

  // Everywhere outside the detected region has no coverage.
  const full = new OffscreenCanvas(bitmap.width, bitmap.height)
  full.getContext("2d")!.drawImage(cropMask, box.x1, box.y1)
  return full
}

/**
 * Inverts a coverage canvas in place (subject → background).
 * @param canvas - The coverage canvas.
 * @returns The same canvas.
 */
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

/**
 * Stores a coverage canvas as a PNG in the project.
 * @param canvas - The coverage canvas.
 * @returns The stored bitmap's reference.
 */
async function saveMaskBitmap(canvas: OffscreenCanvas): Promise<string> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) throw new Error("No project open")
  const ref = `ai-mask-${uuid()}.png`
  const blob = await canvas.convertToBlob({ type: "image/png" })
  await storage.writeAsset(projectId, "masks", ref, blob)
  return ref
}

/**
 * An AI mask record with neutral adjustments.
 * @param kind - Subject or background.
 * @param name - The mask's label.
 * @param bitmapRef - The stored coverage bitmap.
 * @param existingCount - How many masks the photo already has (for the number).
 * @returns The mask.
 */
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

interface GeneratedMask {
  mask: AIMask
  bitmap: ImageBitmap
}

/**
 * Creates a Select Subject (or Select Background) mask: detects and segments the subject on-device, stores the coverage and builds the mask.
 * @param bitmap - The photo.
 * @param existingCount - How many masks the photo already has.
 * @param asBackground - Invert the coverage to select the background.
 * @returns The mask and its coverage bitmap.
 */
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
    useAppStore.getState().status.failOperation(opId, errorMessage(err))
    throw err
  }
}
