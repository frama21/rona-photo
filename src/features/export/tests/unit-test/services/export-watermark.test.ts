/** Watermark logos: kept in the project, or for the session when no project is open. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"
import type { ExportSettings } from "@/core/entities/preset"

const assets = new Map<string, Blob>()
const writeAsset = vi.fn(async (project: string, kind: string, name: string, blob: Blob) => {
  assets.set(`${project}/${kind}/${name}`, blob)
})
const readAsset = vi.fn(
  async (project: string, kind: string, name: string) => assets.get(`${project}/${kind}/${name}`) ?? null
)
await mockModule("@/core/storage/services/storage.service", () => ({ storage: { writeAsset, readAsset } }))

import {
  loadWatermarkBlob,
  saveWatermarkImage,
  watermarkImageUrl,
  watermarkLogo
} from "../../../services/export-watermark.service"

type Watermark = ExportSettings["watermark"]
const wm = (over: Partial<Watermark> = {}) =>
  ({ enabled: true, kind: "image", imageRef: "ref.png", ...over }) as Watermark
const logo = new Blob(["logo"], { type: "image/png" })

beforeEach(() => {
  assets.clear()
  writeAsset.mockClear()
  readAsset.mockClear()
  resetStore(["a"])
})

describe("watermark logos", () => {
  it("stores the logo as an asset of the open project and reads it back by its ref", async () => {
    const ref = await saveWatermarkImage(logo)
    expect(ref).toMatch(/^watermark-.+\.png$/)
    expect(writeAsset).toHaveBeenCalledWith("p1", expect.any(String), ref, logo)
    expect(await watermarkLogo(ref)).toBe(logo)
    expect(await loadWatermarkBlob(wm({ imageRef: ref }), "p1")).toBe(logo)
  })

  it("keeps the logo for the session when no project is open", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = null))
    const ref = await saveWatermarkImage(logo)
    expect(writeAsset).not.toHaveBeenCalled()
    expect(await watermarkLogo(ref)).toBe(logo)
    expect(readAsset).not.toHaveBeenCalled()
    // Another logo that was never stored cannot be found without a project
    expect(await watermarkLogo("other.png")).toBeNull()
  })

  it("gives an object URL for the preview, and null for a logo that is gone", async () => {
    const create = vi.fn(() => "blob:logo")
    const original = URL.createObjectURL
    URL.createObjectURL = create
    try {
      const ref = await saveWatermarkImage(logo)
      expect(await watermarkImageUrl(ref)).toBe("blob:logo")
      expect(create).toHaveBeenCalledWith(logo)
      expect(await watermarkImageUrl("missing.png")).toBeNull()
    } finally {
      URL.createObjectURL = original
    }
  })

  it("loads a logo only for an enabled image watermark with a ref", async () => {
    const ref = await saveWatermarkImage(logo)
    expect(await loadWatermarkBlob(wm({ imageRef: ref, enabled: false }), "p1")).toBeNull()
    expect(await loadWatermarkBlob(wm({ imageRef: ref, kind: "text" }), "p1")).toBeNull()
    expect(await loadWatermarkBlob(wm({ imageRef: undefined }), "p1")).toBeNull()
    expect(await loadWatermarkBlob(wm({ imageRef: ref }), "p1")).toBe(logo)
  })

  it("reads the logo from the project given by the export, not the open one", async () => {
    assets.set("other/masks/ref.png", logo)
    expect(await loadWatermarkBlob(wm(), "other")).toBe(logo)
    expect(readAsset).toHaveBeenCalledWith("other", "masks", "ref.png")
  })
})
