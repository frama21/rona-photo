import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { unstubAllGlobals } from "@/test/globals"
import { correctRedEyePixels, poissonBlend } from "../../../helpers/retouch-pixels.helpers"
import { applyRetouch } from "../../../helpers/retouch.helpers"
import type { RetouchSpot } from "../../../../entities/edit-settings/types/edit-settings.types"
import { FakeCanvas, stubCanvas } from "../../../../../test/render-fake-canvas"

const SIZE = 16
const CENTER = { centerX: 8, centerY: 8, radius: 6, feather: 0, opacity: 100 }

/** A flat SIZE×SIZE image of one colour, shaped like a real ImageData. */
function solid(r: number, g: number, b: number): ImageData {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4)
  for (let i = 0; i < SIZE * SIZE; i++) {
    data[i * 4] = r
    data[i * 4 + 1] = g
    data[i * 4 + 2] = b
    data[i * 4 + 3] = 255
  }
  return { data, width: SIZE, height: SIZE, colorSpace: "srgb" } as ImageData
}

function pixel(img: ImageData, x: number, y: number): [number, number, number] {
  const i = (y * SIZE + x) * 4
  return [img.data[i], img.data[i + 1], img.data[i + 2]]
}

describe("correctRedEyePixels", () => {
  it("neutralises a red pupil into a dark grey", () => {
    const img = solid(220, 40, 45)
    correctRedEyePixels(img, CENTER)
    const [r, g, b] = pixel(img, 8, 8)
    expect(r).toBeLessThan(80) // the red is gone…
    expect(Math.abs(r - g)).toBeLessThan(10) // …and what's left is neutral
    expect(Math.abs(g - b)).toBeLessThan(10)
  })

  // The circle is placed by hand and will always contain skin around the eye.
  // Bleaching it would be worse than leaving the red-eye in.
  it.each([
    ["fair skin", [235, 190, 170]],
    ["ruddy skin", [205, 130, 120]],
    ["brown iris", [110, 75, 55]]
  ] as const)("leaves %s alone — red leads, but not enough", (_label, [r, g, b]) => {
    const img = solid(r, g, b)
    correctRedEyePixels(img, CENTER)
    expect(pixel(img, 8, 8)).toEqual([r, g, b])
  })

  it("preserves the catch light, which is bright but not red", () => {
    const highlight = solid(250, 248, 252)
    const before = pixel(highlight, 8, 8)
    correctRedEyePixels(highlight, CENTER)
    expect(pixel(highlight, 8, 8)).toEqual(before)
  })

  it("touches nothing outside the circle", () => {
    const img = solid(220, 40, 45)
    correctRedEyePixels(img, CENTER)
    expect(pixel(img, 0, 0)).toEqual([220, 40, 45])
    expect(pixel(img, 15, 15)).toEqual([220, 40, 45])
  })

  it("fades toward the rim when feathered", () => {
    const img = solid(220, 40, 45)
    correctRedEyePixels(img, { ...CENTER, feather: 80 })
    const [centerR] = pixel(img, 8, 8)
    const [rimR] = pixel(img, 13, 8) // ~5px out, inside the 6px radius
    expect(centerR).toBeLessThan(rimR)
    expect(rimR).toBeLessThan(220)
  })

  it("scales with opacity", () => {
    const full = solid(220, 40, 45)
    const half = solid(220, 40, 45)
    correctRedEyePixels(full, CENTER)
    correctRedEyePixels(half, { ...CENTER, opacity: 50 })
    expect(pixel(half, 8, 8)[0]).toBeGreaterThan(pixel(full, 8, 8)[0])
    expect(pixel(half, 8, 8)[0]).toBeLessThan(220)
  })

  it("survives a circle that runs off the edge of the image", () => {
    const img = solid(220, 40, 45)
    expect(() => correctRedEyePixels(img, { ...CENTER, centerX: 0, centerY: 0, radius: 10 })).not.toThrow()
    expect(pixel(img, 0, 0)[0]).toBeLessThan(220)
  })
})

describe("poissonBlend", () => {
  const S = 24
  const R = 10
  function grad(base: number): ImageData {
    const data = new Uint8ClampedArray(S * S * 4)
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4
        const v = base + Math.round((x / (S - 1)) * 120) // horizontal ramp
        data[i] = v
        data[i + 1] = v
        data[i + 2] = v
        data[i + 3] = 255
      }
    }
    return { data, width: S, height: S, colorSpace: "srgb" } as ImageData
  }
  function flat(v: number): ImageData {
    const data = new Uint8ClampedArray(S * S * 4)
    for (let i = 0; i < S * S; i++) {
      data[i * 4] = v
      data[i * 4 + 1] = v
      data[i * 4 + 2] = v
      data[i * 4 + 3] = 255
    }
    return { data, width: S, height: S, colorSpace: "srgb" } as ImageData
  }
  // A donor with real texture (a bright vertical band = non-zero Laplacian); a
  // constant offset cannot reproduce it, but Poisson preserves the feature.
  function stripe(): ImageData {
    const data = new Uint8ClampedArray(S * S * 4)
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4
        const v = x >= S / 2 - 1 && x <= S / 2 + 1 ? 220 : 100
        data[i] = v
        data[i + 1] = v
        data[i + 2] = v
        data[i + 3] = 255
      }
    }
    return { data, width: S, height: S, colorSpace: "srgb" } as ImageData
  }
  const at = (img: ImageData, x: number, y: number): number => img.data[(y * S + x) * 4]

  it("pins the boundary to dest while preserving the donor's texture", () => {
    const donor = stripe()
    poissonBlend(donor, flat(160), R, 400)
    // Exterior pixels equal dest exactly — the seam is gone.
    expect(at(donor, 0, 0)).toBe(160)
    expect(at(donor, S - 1, S - 1)).toBe(160)
    // The donor's bright band survives: the centre column is clearly brighter
    // than an interior column off the band (a mean-offset copy could not do this).
    const row = S >> 1
    expect(at(donor, S / 2, row)).toBeGreaterThan(at(donor, S / 2 - R + 2, row) + 10)
  })

  it("is ~idempotent when donor equals dest (flat → flat)", () => {
    const donor = flat(128)
    poissonBlend(donor, flat(128), R, 120)
    for (let p = 0; p < S * S; p++) expect(Math.abs(donor.data[p * 4] - 128)).toBeLessThanOrEqual(1)
  })

  it("does not throw when the interior runs to the patch edge", () => {
    const donor = grad(60)
    expect(() => poissonBlend(donor, flat(128), S, 50)).not.toThrow()
  })
})

describe("applyRetouch", () => {
  beforeEach(() => {
    stubCanvas()
  })
  afterEach(() => unstubAllGlobals())

  const spot = (over: Partial<RetouchSpot> = {}): RetouchSpot => ({
    id: "s",
    mode: "clone",
    srcX: 0.25,
    srcY: 0.5,
    dstX: 0.75,
    dstY: 0.5,
    radius: 0.1,
    feather: 0,
    opacity: 100,
    ...over
  })
  const grey = (v: number) => [v, v, v, 255] as [number, number, number, number]
  /** 100×100: the left half is 100 grey (the donor side), the right half 200. */
  const halves = () => new FakeCanvas(100, 100).paint(x => grey(x < 50 ? 100 : 200))
  const run = (source: FakeCanvas, spots: RetouchSpot[], frame?: Parameters<typeof applyRetouch>[2]) =>
    applyRetouch(source as unknown as OffscreenCanvas, spots, frame) as unknown as FakeCanvas

  it("returns the source itself when there is nothing to retouch", () => {
    const source = halves()
    expect(run(source, [])).toBe(source)
  })

  it("clones the donor disc onto the destination and leaves the source and the surroundings alone", () => {
    const source = halves()
    const out = run(source, [spot()])
    expect(out.at(75, 50)).toEqual(grey(100))
    expect(out.at(75, 25)).toEqual(grey(200))
    expect(out.at(86, 50)).toEqual(grey(200))
    expect(source.at(75, 50)).toEqual(grey(200))
  })

  it("blends by opacity, and fades out towards the rim when feathered", () => {
    expect(run(halves(), [spot({ opacity: 50 })]).at(75, 50)[0]).toBe(150)
    const soft = run(halves(), [spot({ feather: 100 })])
    expect(soft.at(75, 50)[0]).toBeLessThan(115)
    expect(soft.at(82, 50)[0]).toBeGreaterThan(160)
  })

  it("heals by matching the donor to the destination's tone", () => {
    const out = run(halves(), [spot({ mode: "heal" })])
    expect(out.at(75, 50)[0]).toBeGreaterThanOrEqual(199)
  })

  it.each([
    ["the destination disc leaves the photo", { dstX: 0.03, srcX: 0.75 }, 3, 100],
    ["the donor disc leaves the photo", { srcX: 0.03 }, 75, 200]
  ])("heals with a mean colour shift when %s", (_why, over, x, tone) => {
    const out = run(halves(), [spot({ mode: "heal", ...over })])
    expect(out.at(x, 50)[0]).toBe(tone)
  })

  it("does not darken a healed spot that crosses the right or bottom edge", () => {
    const right = run(halves(), [spot({ mode: "heal", dstX: 0.97 })])
    expect(right.at(97, 50)).toEqual(grey(200))
    const corner = new FakeCanvas(100, 100).paint(x => grey(x < 50 ? 100 : 200))
    expect(run(corner, [spot({ mode: "heal", dstY: 0.97 })]).at(75, 97)).toEqual(grey(200))
  })

  it("heals a spot too large for the gradient solver with a mean colour shift", () => {
    const wide = new FakeCanvas(800, 400).paint(x => grey(x < 400 ? 100 : 200))
    const out = run(wide, [spot({ mode: "heal", radius: 0.21 })])
    expect(out.at(600, 200)).toEqual(grey(200))
  })

  it.each([
    ["white", 200, 100, 250, 255],
    ["black", 100, 200, 10, 0]
  ])("clamps the shifted donor at %s", (_end, left, right, outlier, expected) => {
    const source = new FakeCanvas(100, 100).paint(x => grey(x < 50 ? left : right))
    source.pixels.set(grey(outlier), (50 * 100 + 75) * 4) // one donor pixel far from its surroundings
    const out = run(source, [spot({ mode: "heal", dstX: 0.03, srcX: 0.75 })])
    expect(out.at(3, 50)).toEqual(grey(expected))
  })

  it("places spots in full-frame units when the source is one tile of the photo", () => {
    // The right half of a 200×100 photo: a destination at 0.75 of the frame is column 50 of the tile.
    const tile = new FakeCanvas(100, 100).paint(x => grey(x < 20 ? 100 : 200))
    const out = run(tile, [spot({ srcX: 0.55, dstX: 0.75, radius: 0.05 })], {
      x: 100,
      y: 0,
      width: 200,
      height: 100
    })
    expect(out.at(50, 50)).toEqual(grey(100))
    expect(out.at(75, 50)).toEqual(grey(200))
  })

  it("neutralises red eye in place, and ignores a circle entirely outside the photo", () => {
    const red = () => new FakeCanvas(100, 100).paint(() => [220, 40, 45, 255])
    const out = run(red(), [spot({ mode: "redeye" })])
    const [r, g] = out.at(75, 50)
    expect(r).toBeLessThan(80)
    expect(Math.abs(r - g)).toBeLessThan(10)
    expect(out.at(25, 50)).toEqual([220, 40, 45, 255])
    expect(run(red(), [spot({ mode: "redeye", dstX: 1.5 })]).pixels).toEqual(red().pixels)
  })
})
