import { describe, expect, it, vi } from "bun:test"
import { readTilePixels } from "../../../helpers/tile-readback.helpers"
import type { Renderer } from "../../../../render/types/renderer.types"

/** Two rows of one pixel: the first is all 1, the second all 2. */
const rows = () => new Uint8ClampedArray([1, 1, 1, 1, 2, 2, 2, 2])

const renderer = (backend: string, over: Record<string, unknown>) => ({ backend, ...over }) as unknown as Renderer

describe("readTilePixels", () => {
  it("flips WebGL2's bottom-up rows and leaves WebGPU's alone", async () => {
    const sample = vi.fn(async () => ({ data: rows(), width: 1, height: 2 }))
    const gl = await readTilePixels(renderer("webgl2", { sampleCleanOutput: sample }), 8)
    expect(Array.from(gl!)).toEqual([2, 2, 2, 2, 1, 1, 1, 1])
    const gpu = await readTilePixels(renderer("webgpu", { sampleCleanOutput: sample }), 8)
    expect(Array.from(gpu!)).toEqual(Array.from(rows()))
    expect(sample).toHaveBeenCalledWith(Number.POSITIVE_INFINITY) // never downscaled
  })

  it("scales the float target to 16 bits, clamped, top-down", async () => {
    const data = new Float32Array([0, 0.5, 1, 1, -1, 2, 0.25, 1])
    const out = await readTilePixels(
      renderer("webgpu", { readFloatRGBA: async () => ({ data, width: 1, height: 2 }) }),
      16
    )
    expect(Array.from(out!)).toEqual([0, 65535, 16384, 65535, 0, 32768, 65535, 65535])
  })

  it.each([8, 16] as const)("returns null when %i-bit readback gives nothing", async depth => {
    const none = async () => null
    expect(
      await readTilePixels(renderer("webgl2", { sampleCleanOutput: none, readFloatRGBA: none }), depth)
    ).toBeNull()
  })
})
