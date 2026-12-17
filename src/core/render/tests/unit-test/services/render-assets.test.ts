/** Masks, LUTs and the photo look are read and written for the project the caller names, never for "the open one". */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"

const readAsset = vi.fn(async (..._a: unknown[]) => null as Blob | null)
const writeAsset = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: (...a: unknown[]) => readAsset(...a),
    writeAsset: (...a: unknown[]) => writeAsset(...a)
  }
}))
const matchPhotoLook = vi.fn(async (..._a: unknown[]) => null)
await mockModule("@/core/color/profiles/helpers/photo-match.helpers", () => ({
  matchPhotoLook: (...a: unknown[]) => matchPhotoLook(...a)
}))

import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

const cube = `LUT_3D_SIZE 2\n${Array.from({ length: 8 }, () => "1 1 1").join("\n")}\n`
const lutOn = { ...createDefaultEditSettings(), lut: { enabled: true, fileName: "f.cube", intensity: 100 } }

beforeEach(() => {
  resetModules()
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

describe("assets that cannot be read", () => {
  it("reads a stored LUT once, and has none for a corrupt file or a LUT that is off", async () => {
    const { readLutForSettings, cachedLutHash } = await import("../../../services/lut-store.service")
    expect(await readLutForSettings({ ...lutOn, lut: { ...lutOn.lut, enabled: false } }, "p")).toBeNull()
    expect(await readLutForSettings(lutOn, null)).toBeNull()
    expect(readAsset).not.toHaveBeenCalled()

    readAsset.mockResolvedValue(new Blob(["not a lut"]))
    expect(await readLutForSettings(lutOn, "p")).toBeNull()
    expect(cachedLutHash("p", "f.cube")).toBeUndefined()

    readAsset.mockResolvedValue(new Blob([cube]))
    const lut = await readLutForSettings(lutOn, "p")
    expect(lut?.size).toBe(2)
    expect(await readLutForSettings(lutOn, "p")).toBe(lut)
    expect(readAsset).toHaveBeenCalledTimes(2)
    expect(cachedLutHash("p", "f.cube")).toBeDefined()
  })

  it("has no mask bitmap when the stored file does not decode", async () => {
    const { readMaskBitmap } = await import("../../../services/mask-bitmap.service")
    readAsset.mockResolvedValue(new Blob(["x"]))
    stubGlobal("createImageBitmap", async () => Promise.reject(new Error("bad")))
    expect(await readMaskBitmap("m", "p")).toBeNull()
    unstubAllGlobals()
  })

  it("fits a photo look once for concurrent asks, and reports a failed fit as not applied", async () => {
    const { storePhotoLook } = await import("../../../services/photo-look.service")
    const image = {
      id: "a",
      isRaw: true,
      processVersion: 2,
      dimensions: { width: 2, height: 1 },
      editSettings: createDefaultEditSettings()
    }
    readAsset.mockResolvedValue(new Blob(["jpg"]))
    const close = vi.fn()
    stubGlobal("createImageBitmap", async () => ({ width: 2, height: 1, close }))
    const apply = vi.fn(() => {
      throw new Error("store gone")
    })
    const io = { projectId: () => "p", openInDevelop: () => false, apply }
    const ask = () => storePhotoLook(image as never, {} as never, "p", io)
    const first = ask()
    expect(ask()).toBe(first)
    expect(await first).toBe(false)
    expect(matchPhotoLook).toHaveBeenCalledTimes(1)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledTimes(1)
    const again = ask() // the failed run is forgotten, so it can be tried again
    expect(again).not.toBe(first)
    await again
    unstubAllGlobals()
  })
})
