/** Masks, LUTs and the photo look are read and written for the project the caller names, never for "the open one". */
import { describe, it, expect, vi, beforeEach } from "vitest"

const readAsset = vi.fn(async (..._a: unknown[]) => null as Blob | null)
const writeAsset = vi.fn(async (..._a: unknown[]) => undefined)
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: (...a: unknown[]) => readAsset(...a),
    writeAsset: (...a: unknown[]) => writeAsset(...a)
  }
}))
const matchPhotoLook = vi.fn(async (..._a: unknown[]) => null)
vi.mock("@/core/color/profiles/helpers/photo-match.helpers", () => ({
  matchPhotoLook: (...a: unknown[]) => matchPhotoLook(...a)
}))

import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

const cube = `LUT_3D_SIZE 2\n${Array.from({ length: 8 }, () => "1 1 1").join("\n")}\n`
const lutOn = { ...createDefaultEditSettings(), lut: { enabled: true, fileName: "f.cube", intensity: 100 } }

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  readAsset.mockResolvedValue(null)
})

describe("project assets", () => {
  it("keys a stored LUT by its project and does not read it back", async () => {
    const { storeLut, cachedLutHash, readLutForSettings } = await import("../../../services")
    const hash = await storeLut("p1", "f.cube", cube)
    expect(writeAsset).toHaveBeenCalledWith("p1", "masks", "lut-f.cube", expect.any(Blob))
    expect(cachedLutHash("p1", "f.cube")).toBe(hash)
    expect(cachedLutHash("p2", "f.cube")).toBeUndefined()
    expect(await readLutForSettings(lutOn, "p1")).not.toBeNull()
    expect(await readLutForSettings(lutOn, "p2")).toBeNull()
    expect(readAsset).toHaveBeenCalledWith("p2", "masks", "lut-f.cube")
  })

  it("has no mask bitmap without a project or a stored blob", async () => {
    const { readMaskBitmap } = await import("../../../services")
    expect(await readMaskBitmap("m", null)).toBeNull()
    expect(readAsset).not.toHaveBeenCalled()
    expect(await readMaskBitmap("m", "p")).toBeNull()
  })

  it("does not apply a photo look once another project is open", async () => {
    const { storePhotoLook } = await import("../../../services")
    const image = { id: "a", isRaw: true, processVersion: 2, editSettings: createDefaultEditSettings() }
    const apply = vi.fn(() => true)
    const io = { projectId: () => "other", openInDevelop: () => false, apply }
    expect(await storePhotoLook(image as never, {} as never, "p", io)).toBe(false)
    expect(apply).not.toHaveBeenCalled()
  })
})
