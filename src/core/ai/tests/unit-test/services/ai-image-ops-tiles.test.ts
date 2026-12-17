/** Tiled inference: what the model is fed, how the tiles are stitched, and how a run ends early. */
import "@/test/node-env"
import { beforeEach, describe, expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import {
  applyAINoiseReduction,
  applyAISuperResolution,
  EnhancementCancelledError,
  ModelMissingError
} from "../../../services/ai-image-ops.service"
import { PixelCanvas } from "../../../../../test/fake-ai-canvas"

type Tensor = { data: Float32Array; dims: number[] }
const model = {
  available: true,
  /** The tensors the model was given. */
  inputs: [] as Array<{ name: string; dims: number[] }>,
  answer: (input: { data: Float32Array; dims: number[] }, _call: number): Record<string, unknown> => ({
    out: input
  })
}
await mockModule("@/core/ai/services/model-store.service", () => ({
  isModelAvailable: async () => model.available
}))
await mockModule("@/core/ai/services/ai-session.service", () => ({
  aiSessions: {
    createTensor: async (data: Float32Array, dims: number[]) => ({ data, dims }),
    run: async (name: string, input: Tensor) => {
      model.inputs.push({ name, dims: input.dims })
      return model.answer(input, model.inputs.length - 1)
    }
  }
}))

const src = (c: PixelCanvas) => c as unknown as OffscreenCanvas
const out = (c: OffscreenCanvas) => c as unknown as PixelCanvas
/** A model answer of one value, `scale` times the input's size. */
const flat = (input: Tensor, value: number, scale = 1) => {
  const [, , h, w] = input.dims
  return {
    out: { data: new Float32Array(3 * w * h * scale * scale).fill(value), dims: [1, 3, h * scale, w * scale] }
  }
}

beforeEach(() => {
  model.available = true
  model.inputs.length = 0
  model.answer = input => ({ out: input })
  stubGlobal("OffscreenCanvas", PixelCanvas)
})

describe("applyAINoiseReduction", () => {
  it("stitches overlapping tiles back to the source when the model changes nothing, reporting each tile", async () => {
    const source = PixelCanvas.of(300, 10, (x, y) => [x % 256, y * 20, 77])
    const progress: number[] = []
    const result = await applyAINoiseReduction(src(source), 100, { onProgress: f => progress.push(f) })
    expect(out(result).data).toEqual(source.data)
    expect(model.inputs).toEqual([
      { name: "denoise", dims: [1, 3, 10, 224] },
      { name: "denoise", dims: [1, 3, 10, 224] }
    ])
    expect(progress).toEqual([0.5, 1])
  })

  it("ramps from one tile to the next across the overlap instead of leaving a seam", async () => {
    model.answer = (input, call) => flat(input, call) // tile 0 black, tile 1 white
    const result = out(await applyAINoiseReduction(src(new PixelCanvas(432, 40)), 100))
    const red = (x: number) => result.at(x, 20)[0]
    expect([red(0), red(207), red(224), red(431)]).toEqual([0, 0, 255, 255])
    const band = Array.from({ length: 16 }, (_, i) => red(208 + i))
    expect(band).toEqual([...band].sort((a, b) => a - b))
    expect(new Set(band).size).toBe(16)
  })

  it("clamps what the model answers outside 0..1", async () => {
    model.answer = input => flat(input, 2)
    expect(out(await applyAINoiseReduction(src(new PixelCanvas(2, 2)), 100)).at(1, 1)).toEqual([
      255, 255, 255, 255
    ])
    model.answer = input => flat(input, -1)
    expect(out(await applyAINoiseReduction(src(new PixelCanvas(2, 2)), 500)).at(1, 1)).toEqual([0, 0, 0, 255])
  })

  it.each([
    [0, 40],
    [50, 140],
    [-20, 40]
  ])("blends the denoised picture over the source by strength %i", async (strength, expected) => {
    model.answer = input => flat(input, 240 / 255)
    const source = PixelCanvas.of(2, 2, () => [40, 40, 40])
    expect(out(await applyAINoiseReduction(src(source), strength)).at(0, 0)[0]).toBe(expected)
  })

  it("fails with the model's name before any work when the model is missing", async () => {
    model.available = false
    const error = await applyAINoiseReduction(src(new PixelCanvas(2, 2)), 50).catch(e => e)
    expect(error).toBeInstanceOf(ModelMissingError)
    expect(error).toMatchObject({ modelName: "denoise", message: expect.stringContaining("denoise.onnx") })
    expect(model.inputs).toEqual([])
  })

  it("stops at the next tile once cancelled", async () => {
    const stop = new AbortController()
    const run = applyAINoiseReduction(src(new PixelCanvas(300, 2)), 100, {
      signal: stop.signal,
      onProgress: () => stop.abort()
    })
    await expect(run).rejects.toBeInstanceOf(EnhancementCancelledError)
    expect(model.inputs).toHaveLength(1)
  })

  it("fails when the model answers nothing", async () => {
    model.answer = () => ({})
    await expect(applyAINoiseReduction(src(new PixelCanvas(2, 2)), 100)).rejects.toThrow("no output tensor")
  })

  it("fails when the browser gives no 2D context", async () => {
    stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return null
        }
      }
    )
    await expect(applyAINoiseReduction(src(new PixelCanvas(2, 2)), 100)).rejects.toThrow("2D canvas context")
  })
})

describe("applyAISuperResolution", () => {
  const source = PixelCanvas.of(3, 2, () => [10, 20, 30])

  it("returns the model's four-times picture for 4x", async () => {
    model.answer = input => flat(input, 1, 4)
    const result = out(await applyAISuperResolution(src(source), 4))
    expect([result.width, result.height, result.at(11, 7)]).toEqual([12, 8, [255, 255, 255, 255]])
    expect(model.inputs.map(i => i.name)).toEqual(["superres-x4"])
  })

  it("scales it down smoothly for 2x", async () => {
    model.answer = input => flat(input, 1, 4)
    const result = await applyAISuperResolution(src(source), 2)
    expect([result.width, result.height, out(result).at(5, 3)]).toEqual([6, 4, [255, 255, 255, 255]])
    const ctx = out(result).getContext()
    expect([ctx.imageSmoothingEnabled, ctx.imageSmoothingQuality]).toEqual([true, "high"])
  })

  it("assumes the scaled tile size when the model states no shape, and drops what falls outside", async () => {
    model.answer = () => ({ out: { data: new Float32Array(3 * 12 * 8).fill(1), dims: [] } })
    expect(out(await applyAISuperResolution(src(source), 4)).at(11, 7)).toEqual([255, 255, 255, 255])
    model.answer = () => ({ out: { data: new Float32Array(3 * 16 * 10).fill(1), dims: [1, 3, 10, 16] } })
    const larger = out(await applyAISuperResolution(src(source), 4))
    expect([larger.width, larger.height, larger.data.length]).toEqual([12, 8, 12 * 8 * 4])
    expect(larger.at(11, 7)).toEqual([255, 255, 255, 255])
  })
})
