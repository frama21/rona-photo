/** Export guards (B4): the match is fitted before export, and silent differences from Develop become notices. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { resetStore } from "../../../../../tests/store-test-utils"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import type { ExportSettings } from "@/shared/entities/preset"
import type { ImageRecord } from "@/shared/entities/image-record"

const m = vi.hoisted(() => ({
  shouldMatch: vi.fn(),
  loadEditSource: vi.fn(),
  storePhotoLook: vi.fn(),
  exportImages: vi.fn(),
  getLastExportFolder: vi.fn()
}))
vi.mock("@/shared/services/catalog", () => ({
  shouldMatch: m.shouldMatch,
  loadEditSource: m.loadEditSource,
  storePhotoLook: m.storePhotoLook
}))
vi.mock("../../services/export.service", () => ({
  exportImages: m.exportImages,
  getLastExportFolder: m.getLastExportFolder
}))

import { ensurePhotoMatch } from "../../helpers/export-match.helpers"
import { executeExport } from "../../helpers/execute-export.helpers"

const img = { id: "a" } as ImageRecord

beforeEach(() => {
  resetStore(["a"])
  Object.values(m).forEach(f => f.mockReset())
})
afterEach(() => getSnapshot().forEach(t => dismissToast(t.id)))

describe("ensurePhotoMatch", () => {
  it("fits and stores the match first when the photo still needs one", async () => {
    const linear = {}
    m.shouldMatch.mockReturnValueOnce(true).mockReturnValueOnce(false)
    m.loadEditSource.mockResolvedValue({ linear })
    const out = await ensurePhotoMatch(img, () => false)
    expect(m.storePhotoLook).toHaveBeenCalledWith(img, linear)
    expect(out.missing).toBe(false)
  })

  it("does nothing when no match is due", async () => {
    m.shouldMatch.mockReturnValue(false)
    expect(await ensurePhotoMatch(img, () => false)).toEqual({ image: img, missing: false })
    expect(m.loadEditSource).not.toHaveBeenCalled()
  })

  it("continues and reports the match missing when fitting fails, and stops fitting once cancelled", async () => {
    m.shouldMatch.mockReturnValue(true)
    m.loadEditSource.mockRejectedValue(new Error("decode"))
    expect((await ensurePhotoMatch(img, () => false)).missing).toBe(true)
    m.loadEditSource.mockResolvedValue({ linear: {} })
    await ensurePhotoMatch(img, () => true)
    expect(m.storePhotoLook).not.toHaveBeenCalled()
  })
})

describe("export warnings", () => {
  it("each silent difference gets its own warning toast", async () => {
    m.exportImages.mockResolvedValue({
      exported: 3,
      failed: [],
      cancelled: false,
      embeddedPreview: 1,
      cpuFallback: 2,
      matchMissing: 1
    })
    const settings = { format: "jpeg" } as unknown as ExportSettings
    await executeExport([img], settings, { kind: "downloads" })
    const warnings = getSnapshot().filter(t => t.type === "warning")
    expect(warnings).toHaveLength(3)
    expect(warnings.map(w => w.title).join("|")).toMatch(
      /embedded preview.*basic adjustments.*without the camera look/
    )
  })
})
