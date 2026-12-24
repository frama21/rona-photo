/** The photo-match fit (ADR-0032) on synthetic blocks, where the right answer is known. */
import { describe, expect, it } from "bun:test"
import type { PhotoMatch } from "../../../../entities/edit-settings/types/edit-settings.types"
import { RONA_COLOR } from "../../../profiles/constants/camera-profiles.constants"
import { cameraProfileFor, finishPv2 } from "../../../profiles/helpers/camera-profile.helpers"
import { fitPhotoMatch } from "../../../profiles/helpers/photo-solve.helpers"
import { histogramDistance, toneTargets } from "../../../profiles/helpers/photo-tone.helpers"

const BLOCKS = 64 * 36

/**
 * Deterministic pseudo-random working-space colours, a spread of shadows, mids and highlights.
 * @returns Red, green, blue per block.
 */
function sceneColours(): Float64Array {
  let seed = 7
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  const out = new Float64Array(BLOCKS * 3)
  for (let b = 0; b < BLOCKS; b++) {
    const luma = 0.01 + rnd() ** 2 * 1.4
    for (let c = 0; c < 3; c++) out[b * 3 + c] = luma * (0.6 + 0.8 * rnd())
  }
  return out
}

/**
 * What a profile renders the scene to, as the preview's colour would be.
 * @param work - The scene.
 * @param match - The refinement, or undefined for the bundled profile.
 * @returns sRGB 0-255 per block.
 */
function render(work: Float64Array, match: PhotoMatch | undefined): Float64Array {
  const profile = cameraProfileFor(RONA_COLOR.id, match)
  const out = new Float64Array(BLOCKS * 3)
  for (let b = 0; b < BLOCKS; b++) {
    const o = finishPv2([work[b * 3], work[b * 3 + 1], work[b * 3 + 2]], profile, 1)
    for (let c = 0; c < 3; c++) out[b * 3 + c] = o[c] * 255
  }
  return out
}

describe("fitPhotoMatch", () => {
  const scene = sceneColours()

  it("finds a look it is shown: the error against the preview falls well below the bundled profile's", async () => {
    const truth: PhotoMatch = {
      curve: { contrast: 1.7, pivot: 0.45, white: 1.35 },
      saturation: 1.3,
      sectors: []
    }
    const result = await fitPhotoMatch(scene, render(scene, truth))
    expect(result).not.toBeNull()
    expect(result!.before).toBeGreaterThan(2)
    expect(result!.after).toBeLessThan(result!.before * 0.5)
  }, 30_000)

  it("leaves the bundled profile alone when the preview already looks like it", async () => {
    expect(await fitPhotoMatch(scene, render(scene, undefined))).toBeNull()
  }, 30_000)

  it("follows a black-and-white camera preview, and takes its tone from the histogram", async () => {
    const truth: PhotoMatch = { curve: { contrast: 1.7, pivot: 0.45, white: 1.35 }, saturation: 1, sectors: [] }
    const result = await fitPhotoMatch(scene, grey(render(scene, truth)))
    expect(result?.monochrome).toBe(true)
    expect(result!.histogramAfter).toBeLessThan(result!.histogramBefore * 0.5)
  }, 30_000)

  it("does not call a grey scene a black-and-white preview", async () => {
    const greyScene = scene.map((_, i) => scene[i - (i % 3)])
    expect((await fitPhotoMatch(greyScene, render(greyScene, undefined)))?.monochrome).not.toBe(true)
  }, 30_000)
})

describe("tone from the histogram", () => {
  const scene = sceneColours()
  const truth: PhotoMatch = { curve: { contrast: 1.7, pivot: 0.45, white: 1.35 }, saturation: 1.3, sectors: [] }

  it("finds the tone where the pixels sit elsewhere (misregistration, local contrast)", () => {
    const tone = toneTargets(scene, shuffle(render(scene, truth)))
    // ~3 levels is the floor: ranks are taken on working-space luminance, and saturation moves luma a little
    expect(histogramDistance(tone, truth)).toBeLessThan(4)
    expect(histogramDistance(tone, undefined)).toBeGreaterThan(histogramDistance(tone, truth) * 3)
  })

  it("never keeps a fit that moves the photo's tone away from the preview's histogram", async () => {
    const target = shuffle(render(scene, truth)) // the blocks do not line up at all
    const result = await fitPhotoMatch(scene, target)
    if (result) expect(result.histogramAfter).toBeLessThanOrEqual(result.histogramBefore)
  }, 30_000)

  it("leaves out the quantiles the preview clipped", () => {
    const clipped = render(scene, truth).map(v => Math.min(255, v * 1.6))
    const tone = toneTargets(scene, clipped)
    expect(tone.luma.length).toBeGreaterThan(5)
    expect(Math.max(...tone.luma)).toBeLessThan(253)
  })
})

/**
 * The same colours, block order shuffled (deterministically): the histogram is unchanged, the blocks no longer line up.
 * @param srgb - sRGB per block.
 * @returns The shuffled copy.
 */
function shuffle(srgb: Float64Array): Float64Array {
  const out = new Float64Array(srgb.length)
  for (let b = 0; b < BLOCKS; b++) {
    const from = (b * 7919) % BLOCKS
    for (let c = 0; c < 3; c++) out[b * 3 + c] = srgb[from * 3 + c]
  }
  return out
}

/**
 * The preview as a black-and-white camera picture style renders it: every block its own luma.
 * @param srgb - sRGB per block.
 * @returns The grey copy.
 */
function grey(srgb: Float64Array): Float64Array {
  const out = new Float64Array(srgb.length)
  for (let b = 0; b < BLOCKS; b++) {
    const l = 0.2126 * srgb[b * 3] + 0.7152 * srgb[b * 3 + 1] + 0.0722 * srgb[b * 3 + 2]
    out.fill(l, b * 3, b * 3 + 3)
  }
  return out
}
