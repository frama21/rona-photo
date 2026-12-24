/** Deterministic inputs of the photo-match golden tests (ADR-0032). */
import { applyMat3, cameraToWorking } from "../../../helpers/raw-color.helpers"
import { toHalf } from "../../../helpers/raw-transfer.helpers"
import { RONA_COLOR } from "../../../profiles/constants/camera-profiles.constants"
import { cameraProfileFor, finishPv2 } from "../../../profiles/helpers/camera-profile.helpers"
import type { PhotoMatch } from "../../../../entities/edit-settings/types/edit-settings.types"
import type { LinearImage, RawColor } from "../../../types"

const BLOCKS = 64 * 36

const TONE: PhotoMatch = { curve: { contrast: 1.7, pivot: 0.45, white: 1.35 }, saturation: 1.3, sectors: [] }
const SECTORS: PhotoMatch = {
  curve: { contrast: 1.55, pivot: 0.5, white: 1.2 },
  saturation: 1.1,
  sectors: [
    { center: 130, width: 40, hueShift: 12, saturation: 1.4 },
    { center: 250, width: 35, hueShift: -15, saturation: 0.7 }
  ]
}

const COLOR: RawColor = {
  camToSrgb: [1.6, -0.4, -0.2, -0.2, 1.4, -0.2, 0, -0.5, 1.5],
  asShotKelvin: 5500,
  asShotTint: 0,
  baselineExposure: 1
}

/**
 * A linear congruential generator.
 * @param seed - The start.
 * @returns Values in 0-1.
 */
function random(seed: number): () => number {
  return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
}

/**
 * Working-space colours, a spread of shadows, mids and highlights.
 * @param seed - The generator's start.
 * @returns Red, green, blue per block.
 */
function scene(seed: number): Float64Array {
  const rnd = random(seed)
  const out = new Float64Array(BLOCKS * 3)
  for (let b = 0; b < BLOCKS; b++) {
    const luma = 0.01 + rnd() ** 2 * 1.4
    for (let c = 0; c < 3; c++) out[b * 3 + c] = luma * (0.6 + 0.8 * rnd())
  }
  return out
}

/**
 * The scene as a profile renders it.
 * @param work - The scene.
 * @param match - The refinement, or undefined for the bundled profile.
 * @returns sRGB 0-255 per block.
 */
function render(work: Float64Array, match?: PhotoMatch): Float64Array {
  const profile = cameraProfileFor(RONA_COLOR.id, match)
  const out = new Float64Array(work.length)
  for (let k = 0; k < work.length; k += 3) {
    const o = finishPv2([work[k], work[k + 1], work[k + 2]], profile, 1)
    for (let c = 0; c < 3; c++) out[k + c] = o[c] * 255
  }
  return out
}

/** Block inputs of `fitPhotoMatch`: name, working-space colours, preview colours. */
export function blockCases(): Array<[string, Float64Array, Float64Array]> {
  const a = scene(7)
  const b = scene(1234)
  const grey = render(a, TONE)
  for (let k = 0; k < grey.length; k += 3)
    grey.fill(0.2126 * grey[k] + 0.7152 * grey[k + 1] + 0.0722 * grey[k + 2], k, k + 3)
  const greyScene = a.map((_, i) => a[i - (i % 3)])
  const rnd = random(99)
  const noisy = render(b, SECTORS).map(v => Math.min(255, Math.max(0, v + (rnd() - 0.5) * 24)))
  const toned = render(a, TONE)
  const shuffled = toned.map((_, i) => toned[((Math.floor(i / 3) * 7919) % BLOCKS) * 3 + (i % 3)])
  return [
    ["tone look", a, render(a, TONE)],
    ["bundled look", a, render(a)],
    ["black and white preview", a, grey],
    ["grey scene", greyScene, render(greyScene)],
    ["shuffled blocks", a, shuffled],
    ["hue sectors", b, render(b, SECTORS)],
    ["hue sectors with noise", b, noisy],
    ["clipped preview", a, toned.map(v => Math.min(255, v * 1.6))]
  ]
}

/**
 * A linear image of uneven block sizes with per-pixel noise, and the camera preview's pixels at both sizes.
 * @returns The image and the RGBA of each sample size, by width.
 */
export function imageCase(): { linear: LinearImage; samples: Record<number, Uint8ClampedArray> } {
  const width = 333
  const height = 187
  const rnd = random(5)
  const data = new Uint16Array(width * height * 4)
  const rgb: number[][] = []
  const profile = cameraProfileFor(RONA_COLOR.id, TONE)
  const m = cameraToWorking(COLOR)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const luma = 0.005 + (((x >> 5) * 31 + (y >> 5) * 17) % 101) / 180
      const cam = [0, 1, 2].map(c => luma * (0.5 + (((x >> 5) * (c + 3) + (y >> 5)) % 7) / 8 + rnd() * 0.05))
      data.set([toHalf(cam[0]), toHalf(cam[1]), toHalf(cam[2]), toHalf(1)], (y * width + x) * 4)
      const work = applyMat3(m, cam[0] * 2, cam[1] * 2, cam[2] * 2)
      rgb.push(finishPv2(work, profile, 1).map(v => Math.round(v * 255)))
    }
  /**
   * The preview drawn at a size (nearest pixel).
   * @param w - Width.
   * @param h - Height.
   * @returns RGBA8 pixels.
   */
  const sample = (w: number, h: number): Uint8ClampedArray => {
    const out = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const at = Math.floor((y * height) / h) * width + Math.floor((x * width) / w)
        out.set([...rgb[at], 255], (y * w + x) * 4)
      }
    return out
  }
  return {
    linear: { kind: "linear", width, height, data, color: COLOR },
    samples: { 256: sample(256, 144), 128: sample(128, 72) }
  }
}
