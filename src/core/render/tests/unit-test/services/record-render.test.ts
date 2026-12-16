/** One render body: the LUT and AI masks come from the project named in the options. */
import { describe, it, expect, vi } from "vitest"

const readAsset = vi.fn(async (..._a: unknown[]) => new Blob(["mask"]))
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...a) }
}))

import { renderRecordToCanvas } from "../../../services/record-render.service"
import { grainSeedFor } from "../../../helpers/record-render.helpers"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

describe("renderRecordToCanvas", () => {
  it("loads AI masks from the given project, caps the size and seeds grain by photo", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1 }))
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
    expect(renderer.setMaskBitmap).toHaveBeenCalledOnce()
    expect(canvas).toEqual({ width: 4, height: 2 })
    expect(renderer.render.mock.calls[0][2]).toMatchObject({ grainSeed: grainSeedFor(image) })
    vi.unstubAllGlobals()
  })
})
