/** Subject masks: which person is segmented, where the coverage lands, and the fall back to the whole photo. */
import "@/test/node-env"
import { beforeEach, describe, expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { subjectCoverage } from "../../../services/subject-mask.service"
import { PixelCanvas } from "../../../../../test/fake-ai-canvas"

type Tensor = { data: Float32Array; dims: number[] }
const SIDE = 320
const models = {
  /** Detector rows: class, score, x1, y1, x2, y2. */
  rows: [] as number[][],
  /** U²-Net's saliency at a pixel of its square. */
  saliency: (_x: number, _y: number): number => 0,
  detectorFeeds: null as null | { image: { data: Float32Array }; scale_factor: { data: Float32Array } },
  segmenterInputs: [] as Array<{ data: Float32Array; dims: number[] }>
}
await mockModule("@/core/ai/services/ai-session.service", () => ({
  aiSessions: {
    createTensor: async (data: Float32Array, dims: number[]) => ({ data, dims }),
    loadModel: async (name: string) => ({
      outputNames: ["out"],
      run: async (feeds: NonNullable<typeof models.detectorFeeds>) => {
        if (name !== "picodet-s") throw new Error("the detector runs through its own feeds only")
        models.detectorFeeds = feeds
        return { out: { data: new Float32Array(models.rows.flat()) } }
      }
    }),
    run: async (name: string, input: Tensor) => {
      if (name !== "u2netp") throw new Error(name)
      models.segmenterInputs.push(input)
      const map = new Float32Array(320 * 320)
      for (let i = 0; i < map.length; i++) map[i] = models.saliency(i % 320, Math.floor(i / 320))
      return { out: { data: map } }
    }
  }
}))

const photo = PixelCanvas.of(100, 80, () => [200, 100, 50])
const cover = async (asBackground = false) =>
  (await subjectCoverage(photo as unknown as ImageBitmap, asBackground)) as unknown as PixelCanvas
/** Coverage (red) at some points. */
const at = (c: PixelCanvas, ...points: Array<[number, number]>) => points.map(([x, y]) => c.at(x, y)[0])
const person = (score: number, x1: number, y1: number, x2: number, y2: number) => [0, score, x1, y1, x2, y2]

beforeEach(() => {
  stubGlobal("OffscreenCanvas", PixelCanvas)
  models.rows = []
  models.saliency = x => (x < SIDE / 2 ? 0.2 : 0.8)
  models.segmenterInputs.length = 0
})

describe("subjectCoverage", () => {
  it("feeds both models the photo resized and normalised their own way", async () => {
    await cover()
    const detector = models.detectorFeeds!
    expect(detector.image.data[0]).toBeCloseTo((200 - 123.675) / 58.395, 5)
    expect(detector.image.data[SIDE * SIDE]).toBeCloseTo((100 - 116.28) / 57.12, 5)
    expect(Array.from(detector.scale_factor.data)).toEqual([4, expect.closeTo(3.2, 5)])
    const [segmenter] = models.segmenterInputs
    expect(segmenter.dims).toEqual([1, 3, SIDE, SIDE])
    expect(segmenter.data[0]).toBeCloseTo((200 / 200 - 0.485) / 0.229, 5)
    expect(segmenter.data[2 * SIDE * SIDE]).toBeCloseTo((50 / 200 - 0.406) / 0.225, 5)
  })

  it("segments the whole photo when nobody is found, stretching the saliency to full range", async () => {
    models.rows = [
      person(0.4, 0, 0, 50, 50), // below the threshold
      [2, 0.99, 0, 0, 50, 50] // not a person
    ]
    const mask = await cover()
    expect([mask.width, mask.height]).toEqual([100, 80])
    expect(at(mask, [0, 0], [49, 79], [50, 0], [99, 79])).toEqual([0, 0, 255, 255])
  })

  it("selects the background as the inverse", async () => {
    expect(at(await cover(true), [0, 0], [99, 79])).toEqual([255, 0])
  })

  // A real canvas drops the colour of a transparent pixel, so coverage outside the box has to be opaque.
  it("selects everything around the person's box as background", async () => {
    models.rows = [person(0.9, 20, 10, 60, 50)]
    const mask = await cover(true)
    expect([mask.at(0, 0), mask.at(99, 79)]).toEqual([
      [255, 255, 255, 255],
      [255, 255, 255, 255]
    ])
  })

  it("segments only the padded box of the most certain person, at its place in the photo", async () => {
    models.rows = [person(0.6, 0, 0, 10, 10), person(0.9, 20, 10, 60, 50), person(0.7, 70, 60, 90, 70)]
    const mask = await cover()
    // 40x40 box, 15% wider on every side: x 14..66, y 4..56
    expect([mask.width, mask.height]).toEqual([100, 80])
    expect(at(mask, [13, 30], [14, 30], [39, 30], [40, 30], [65, 4], [65, 55], [66, 30], [65, 56])).toEqual([
      0, 0, 0, 255, 255, 255, 0, 0
    ])
  })

  it("falls back to the whole photo for a box that lies outside it", async () => {
    models.rows = [person(0.9, 150, 10, 160, 50)]
    expect(at(await cover(), [0, 0], [99, 79])).toEqual([0, 255])
  })

  it("gives no coverage for a flat saliency map", async () => {
    models.saliency = () => 0.5
    expect(at(await cover(), [0, 0], [99, 79])).toEqual([0, 0])
  })
})
