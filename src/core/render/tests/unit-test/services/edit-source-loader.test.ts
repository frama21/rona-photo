/** The edit source loader reads for the project it is told is open, and keeps what it loaded. */
import { describe, it, expect, vi } from "vitest"

const readAsset = vi.fn(async (..._a: unknown[]) => new Blob(["jpg"]))
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...a) }
}))

import { EditSourceLoader } from "../../../services/edit-source-loader.service"

/** A loader with `projectId` open. */
const make = (projectId: string | null) =>
  new EditSourceLoader({
    projectId: () => projectId,
    record: () => undefined,
    previewSize: () => 1920,
    constrained: () => false,
    originalBlob: async () => null,
    setAsShot: vi.fn(),
    loadLinear: async () => null,
    trimLinear: async () => undefined,
    storeLook: async () => false,
    thumbnails: () => null
  })
const image = { id: "a", isRaw: false } as never

describe("EditSourceLoader", () => {
  it("has nothing without a project", async () => {
    expect(await make(null).load(image)).toBeNull()
    expect(await make(null).open(image)).toBeNull()
    expect(readAsset).not.toHaveBeenCalled()
  })

  it("reads the project's preview once, and frees it on dispose", async () => {
    const close = vi.fn()
    vi.stubGlobal("createImageBitmap", async () => ({ width: 4, height: 2, close }))
    const loader = make("p")
    const first = await loader.load(image)
    expect(await loader.load(image)).toBe(first)
    expect(readAsset.mock.calls).toEqual([["p", "previews", "a.jpg", "preview"]])
    loader.dispose()
    expect(close).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })
})
