/** The catalog's readers of generated masks and import previews pass the open project on to the render layer. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { makeImageRecord } from "@/test/factories"

const bitmap = { width: 2, height: 2 } as unknown as ImageBitmap
const readMaskBitmap = vi.fn<(ref: string, projectId: string | null) => Promise<ImageBitmap | null>>()
const readImportPreview = vi.fn<(projectId: string, image: unknown) => Promise<ImageBitmap | null>>()
await mockModule("@/core/render", async original => ({ ...original, readMaskBitmap, readImportPreview }))

import { useAppStore } from "@/app/stores"
import { loadMaskBitmap } from "@/shared/services/processing/services/mask-bitmap.service"
import { loadImportPreview } from "@/shared/services/processing/services/import-preview.service"

beforeEach(() => {
  readMaskBitmap.mockReset().mockResolvedValue(bitmap)
  readImportPreview.mockReset().mockResolvedValue(bitmap)
  resetStore(["a"])
})

describe("loadMaskBitmap", () => {
  it("reads the mask from the open project by default", async () => {
    expect(await loadMaskBitmap("mask-1.png")).toBe(bitmap)
    expect(readMaskBitmap).toHaveBeenCalledWith("mask-1.png", "p1")
  })

  it("reads it from the project it is given", async () => {
    await loadMaskBitmap("mask-1.png", "other")
    expect(readMaskBitmap).toHaveBeenCalledWith("mask-1.png", "other")
  })

  it("gives nothing back when the storage has no such mask", async () => {
    readMaskBitmap.mockResolvedValue(null)
    expect(await loadMaskBitmap("gone.png")).toBeNull()
  })
})

describe("loadImportPreview", () => {
  const raw = makeImageRecord("r", { isRaw: true })

  it("reads the camera preview of a RAW from the open project", async () => {
    expect(await loadImportPreview(raw)).toBe(bitmap)
    expect(readImportPreview).toHaveBeenCalledWith("p1", raw)
  })

  it("has none for a photo that does not open from a linear source", async () => {
    expect(await loadImportPreview(makeImageRecord("j"))).toBeNull()
    expect(await loadImportPreview({ ...raw, unsupported: true })).toBeNull()
    expect(readImportPreview).not.toHaveBeenCalled()
  })

  it("has none without an open project", async () => {
    useAppStore.setState(useAppStore.getInitialState(), true)
    expect(await loadImportPreview(raw)).toBeNull()
    expect(readImportPreview).not.toHaveBeenCalled()
  })
})
