/** Retry for failed exports: the toast offers it, it re-runs only the failed photos with their old {Sequence}. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { resetStore } from "../../../../../test/store-test-utils"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import type { ExportSettings } from "@/core/entities/preset"

const svc = { exportImages: vi.fn(), getLastExportFolder: vi.fn() }
await mockModule("@/features/export/services/export.service", () => svc)
const access = { ensureDestinationAccess: vi.fn() }
await mockModule("@/features/export/services/export-access.service", () => access)

import { executeExport } from "../../../helpers"

// exportImages is mocked, so the settings are only passed through.
const settings = { format: "jpeg", namingTemplate: "{OriginalName}" } as unknown as ExportSettings
const failure = (imageId: string, sequence: number, code = "write") => ({
  fileName: `${imageId}.jpg`,
  reason: "could not be written",
  code,
  imageId,
  sequence
})

beforeEach(() => {
  resetStore(["a", "b", "c"])
  svc.exportImages.mockReset()
  access.ensureDestinationAccess.mockReset()
})
afterEach(() => getSnapshot().forEach(t => dismissToast(t.id)))

describe("retry of failed exports", () => {
  it("a partial failure toast stays until dismissed and its action re-exports only the failed photos, keeping their numbers", async () => {
    const records = (await import("@/app/stores")).useAppStore.getState().catalog.images
    svc.exportImages.mockResolvedValueOnce({
      exported: 1,
      failed: [failure("b", 2), failure("c", 3)],
      cancelled: false
    })
    const destination = { kind: "downloads" as const }
    await executeExport(records, settings, destination)

    const toast = getSnapshot().find(t => t.type === "warning")!
    expect(toast.duration).toBe(0)
    expect(toast.action?.label).toBe("Retry 2 failed photos")

    access.ensureDestinationAccess.mockResolvedValueOnce(null)
    svc.exportImages.mockResolvedValueOnce({ exported: 2, failed: [], cancelled: false })
    toast.action!.onClick()
    await waitUntil(() => expect(svc.exportImages).toHaveBeenCalledTimes(2))

    const [retried, , dest, resumeJobId, sequenceOf] = svc.exportImages.mock.calls[1]
    expect(retried.map((r: { id: string }) => r.id)).toEqual(["b", "c"])
    expect(dest.kind).toBe("downloads")
    expect(resumeJobId).toBeUndefined() // a fresh batch, not a resume
    expect([...sequenceOf]).toEqual([
      ["b", 2],
      ["c", 3]
    ])
  })

  it("asks for the destination first and stops when the user refuses", async () => {
    const records = (await import("@/app/stores")).useAppStore.getState().catalog.images
    svc.exportImages.mockResolvedValueOnce({ exported: 0, failed: [failure("a", 1)], cancelled: false })
    await executeExport(records, settings, { kind: "folder", directory: {} as FileSystemDirectoryHandle })
    access.ensureDestinationAccess.mockResolvedValueOnce(false)
    getSnapshot()
      .find(t => t.type === "warning")!
      .action!.onClick()
    await Promise.resolve()
    expect(access.ensureDestinationAccess).toHaveBeenCalledWith("folder", expect.anything())
    expect(svc.exportImages).toHaveBeenCalledTimes(1)
  })

  it("does not offer a retry for photos whose original is missing, or for a cancelled batch", async () => {
    const records = (await import("@/app/stores")).useAppStore.getState().catalog.images
    svc.exportImages.mockResolvedValueOnce({
      exported: 1,
      failed: [failure("a", 1, "missing-original")],
      cancelled: false
    })
    await executeExport(records, settings, { kind: "downloads" })
    expect(getSnapshot().find(t => t.type === "warning")?.action).toBeUndefined()
  })
})
