/** One render body: the LUT and AI masks come from the project named in the options. */
import { describe, it, expect, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"

const readAsset = vi.fn(async (..._a: unknown[]) => new Blob(["mask"]))
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...a) }
}))

import { renderRecordToCanvas } from "../../../services/record-render.service"
import { grainSeedFor } from "../../../helpers/record-render.helpers"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

describe("renderRecordToCanvas", () => {
  it("loads AI masks from the given project, caps the size and seeds grain by photo", async () => {
    stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1 }))
    const renderer = {
      isAvailable: true,
      hasMaskBitmap: () => false,
      setMaskBitmap: vi.fn(),
      setImage: vi.fn(),
      setLUT: vi.fn(),
      render: vi.fn()
    }
    const image = {
      id: "abcd",
      editSettings: createDefaultEditSettings(),
      masks: [{ id: "m", kind: "ai-subject", bitmapRef: "ref", enabled: true }],
      dimensions: { width: 8, height: 4 }
    }
    const canvas = { width: 0, height: 0 }
    const bitmap = { width: 8, height: 4 }
    await renderRecordToCanvas(renderer as never, canvas as never, bitmap as never, image as never, {
      projectId: "p",
      maxDim: 4
    })
    expect(readAsset).toHaveBeenCalledWith("p", "masks", "ref")
    expect(renderer.setMaskBitmap).toHaveBeenCalledTimes(1)
    expect(canvas).toEqual({ width: 4, height: 2 })
    expect(renderer.render.mock.calls[0][2]).toMatchObject({ grainSeed: grainSeedFor(image) })
    unstubAllGlobals()
  })
})

describe("renderRecordToCanvas without a GPU", () => {
  const source = { width: 8, height: 4 }
  const record = () => ({ id: "abcd", editSettings: createDefaultEditSettings(), masks: [], dimensions: source })
  const cpu = { isAvailable: false } as never
  const canvas2d = () => {
    const ctx = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray([100, 100, 100, 255]), width: 1, height: 1 })),
      putImageData: vi.fn()
    }
    return { ctx, canvas: { width: 0, height: 0, getContext: () => ctx } }
  }

  it("draws the crop and applies the adjustments on the CPU", async () => {
    const image = record()
    image.editSettings.exposure = 1
    image.editSettings.crop = {
      ...image.editSettings.crop,
      enabled: true,
      rect: { x: 0.5, y: 0, width: 0.5, height: 1 }
    }
    const { ctx, canvas } = canvas2d()
    await renderRecordToCanvas(cpu, canvas as never, source as never, image as never)
    expect(ctx.drawImage).toHaveBeenCalledWith(source, 4, 0, 4, 4, 0, 0, 4, 4)
    expect(ctx.putImageData.mock.calls[0][0].data[0]).toBeGreaterThan(100)
  })

  it("only draws for the original, uncropped when asked", async () => {
    const { ctx, canvas } = canvas2d()
    await renderRecordToCanvas(cpu, canvas as never, source as never, record() as never, {
      showOriginal: true,
      applyCrop: false
    })
    expect(ctx.drawImage).toHaveBeenCalledWith(source, 0, 0, 8, 4, 0, 0, 8, 4)
    expect(ctx.getImageData).not.toHaveBeenCalled()
  })

  it("does nothing without a source, without an 8-bit source, or without a 2D context", async () => {
    const { ctx, canvas } = canvas2d()
    await renderRecordToCanvas(cpu, canvas as never, null, record() as never)
    expect(canvas.width).toBe(0)
    await renderRecordToCanvas(cpu, canvas as never, null, record() as never, { linear: source as never })
    expect(ctx.drawImage).not.toHaveBeenCalled()
    const bare = { width: 0, height: 0, getContext: () => null }
    await renderRecordToCanvas(cpu, bare as never, source as never, record() as never)
    expect([bare.width, bare.height]).toEqual([8, 4])
  })

  it("boosts sharpening for output, capped at 150, without changing the record", async () => {
    const image = record()
    image.editSettings.sharpening.amount = 140
    const render = vi.fn()
    const gpu = { isAvailable: true, setImage: vi.fn(), setLUT: vi.fn(), render, hasMaskBitmap: () => false }
    await renderRecordToCanvas(gpu as never, { width: 0, height: 0 } as never, source as never, image as never, {
      sharpenBoost: 30
    })
    expect(render.mock.calls[0][0].sharpening.amount).toBe(150)
    expect(image.editSettings.sharpening.amount).toBe(140)
  })
})
