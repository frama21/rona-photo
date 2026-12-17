/** What the user is told after a batch export: cancelled, paused, notices, errors; and how a paused batch resumes. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { resetStore } from "../../../../../test/store-test-utils"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { retryExportQueue } from "@/shared/components/export-queue/services"
import type { ExportSettings } from "@/core/entities/preset"
import type { ExportCheckpoint } from "../../../types"

const svc = { exportImages: vi.fn(), getLastExportFolder: vi.fn() }
await mockModule("@/features/export/services/export.service", () => svc)
const access = { ensureDestinationAccess: vi.fn() }
await mockModule("@/features/export/services/export-access.service", () => access)
const checkpoint = { readExportCheckpoint: vi.fn<() => ExportCheckpoint | null>() }
await mockModule("@/features/export/services/export-checkpoint.service", () => checkpoint)
const ensureHandlePermission = vi.fn<(h: unknown, mode: string) => Promise<boolean>>()
await mockModule("@/core/storage/helpers/directory-files.helpers", () => ({ ensureHandlePermission }))

import { executeExport } from "../../../helpers"
import { useAppStore } from "@/app/stores"

const settings = { format: "jpeg", namingTemplate: "{OriginalName}" } as unknown as ExportSettings
const dir = { name: "out" } as unknown as FileSystemDirectoryHandle
const ok = { exported: 3, failed: [], cancelled: false, written: [] }
const records = () => useAppStore.getState().catalog.images
const toasts = () => getSnapshot()

beforeEach(() => {
  resetStore(["a", "b", "c"])
  Object.values(svc).forEach(f => f.mockReset())
  access.ensureDestinationAccess.mockReset()
  checkpoint.readExportCheckpoint.mockReset()
  ensureHandlePermission.mockReset()
})
afterEach(() => toasts().forEach(t => dismissToast(t.id)))

describe("export outcome toasts", () => {
  it("says how many photos were exported before the batch was cancelled, or nothing when none was", async () => {
    svc.exportImages.mockResolvedValueOnce({ ...ok, exported: 2, cancelled: true })
    await executeExport(records(), settings, { kind: "downloads" })
    const t = toasts().find(x => x.type === "info")!
    expect(t.title).toBe("Export cancelled")
    expect(t.description).toBe("2 photos exported before cancelling.")
    toasts().forEach(x => dismissToast(x.id))
    svc.exportImages.mockResolvedValueOnce({ ...ok, exported: 0, cancelled: true })
    await executeExport(records(), settings, { kind: "downloads" })
    expect(toasts().find(x => x.type === "info")!.description).toBeUndefined()
  })

  it("warns about each silent difference from Develop after a successful batch", async () => {
    svc.exportImages.mockResolvedValueOnce({ ...ok, embeddedPreview: 1, cpuFallback: 2, matchMissing: 3 })
    await executeExport(records(), settings, { kind: "downloads" })
    const warnings = toasts().filter(x => x.type === "warning")
    expect(warnings).toHaveLength(3)
    expect(warnings.map(w => w.title).join("|")).toContain("embedded preview")
    expect(warnings.map(w => w.title).join("|")).toContain("basic adjustments")
    expect(warnings.map(w => w.title).join("|")).toContain("camera look")
    expect(toasts().some(x => x.type === "success")).toBe(true)
  })

  it("reports an export that throws", async () => {
    svc.exportImages.mockRejectedValueOnce(new Error("no space"))
    await executeExport(records(), settings, { kind: "downloads" })
    const t = toasts().find(x => x.type === "error")!
    expect(t.title).toBe("Export failed")
    expect(t.description).toBe("no space")
  })

  it("the mobile sheet's retry runs the same retry of the failed photos", async () => {
    svc.exportImages.mockResolvedValueOnce({
      ...ok,
      exported: 1,
      failed: [{ fileName: "b.jpg", reason: "write", code: "write", imageId: "b", sequence: 2 }],
      written: [{ imageId: "a", path: "a.jpg", inProject: null }]
    })
    await executeExport(records(), settings, { kind: "downloads" })
    access.ensureDestinationAccess.mockResolvedValueOnce(null)
    svc.exportImages.mockResolvedValueOnce(ok)
    retryExportQueue()
    await waitUntil(() => expect(svc.exportImages).toHaveBeenCalledTimes(2))
    const [retried, , , , sequenceOf, taken] = svc.exportImages.mock.calls[1]
    expect(retried.map((r: { id: string }) => r.id)).toEqual(["b"])
    expect([...sequenceOf]).toEqual([["b", 2]])
    expect(taken).toEqual(["a.jpg"])
  })

  it("a retry whose photos were all removed meanwhile exports nothing", async () => {
    svc.exportImages.mockResolvedValueOnce({
      ...ok,
      failed: [{ fileName: "z.jpg", reason: "write", code: "write", imageId: "gone", sequence: 1 }]
    })
    await executeExport(records(), settings, { kind: "downloads" })
    access.ensureDestinationAccess.mockResolvedValueOnce(null)
    retryExportQueue()
    await waitUntil(() => expect(access.ensureDestinationAccess).toHaveBeenCalled())
    await Promise.resolve()
    expect(svc.exportImages).toHaveBeenCalledTimes(1)
  })
})

describe("paused export", () => {
  const paused = (resume?: ExportCheckpoint) => ({ ...ok, exported: 1, paused: true, resume })
  const left: ExportCheckpoint = {
    jobId: "job1",
    remaining: ["b", "gone", "c"],
    total: 3,
    settings,
    destinationKind: "folder",
    written: ["a.jpg"]
  }
  /** Runs a paused batch and presses "Resume". */
  const pressResume = async (
    result: ReturnType<typeof paused>,
    destination: { kind: "folder"; directory?: FileSystemDirectoryHandle }
  ) => {
    svc.exportImages.mockResolvedValueOnce(result)
    await executeExport(records(), settings, destination)
    const t = toasts().find(x => x.type === "warning")!
    expect(t.title).toBe("Folder permission expired")
    expect(t.duration).toBe(0)
    expect(t.action?.label).toBe("Resume")
    t.action!.onClick()
  }

  it("keeps a toast with a Resume button instead of the normal outcome", async () => {
    await pressResume(paused(left), { kind: "folder", directory: dir })
    expect(toasts().some(x => x.type === "success")).toBe(false)
  })

  it("Resume asks for the folder permission again, then exports what is left into the same batch", async () => {
    ensureHandlePermission.mockResolvedValue(true)
    await pressResume(paused(left), { kind: "folder", directory: dir })
    svc.exportImages.mockResolvedValueOnce(ok)
    await waitUntil(() => expect(svc.exportImages).toHaveBeenCalledTimes(2))
    expect(ensureHandlePermission).toHaveBeenCalledWith(dir, "readwrite")
    const [resumed, passedSettings, dest, jobId, sequenceOf, taken] = svc.exportImages.mock.calls[1]
    expect(resumed.map((r: { id: string }) => r.id)).toEqual(["b", "c"]) // the removed photo is skipped
    expect(passedSettings).toBe(settings)
    expect(dest).toEqual({ kind: "folder", directory: dir })
    expect(jobId).toBe("job1")
    expect(sequenceOf).toBeUndefined()
    expect(taken).toEqual(["a.jpg"])
  })

  it("Resume reads the stored checkpoint and the last used folder when the result carries neither", async () => {
    checkpoint.readExportCheckpoint.mockReturnValue(left)
    svc.exportImages.mockResolvedValue(ok)
    svc.getLastExportFolder.mockResolvedValue(dir)
    ensureHandlePermission.mockResolvedValue(true)
    await pressResume(paused(), { kind: "folder" })
    await waitUntil(() => expect(svc.exportImages).toHaveBeenCalledTimes(2))
    expect(svc.getLastExportFolder).toHaveBeenCalled()
    expect(svc.exportImages.mock.calls[1][2]).toEqual({ kind: "folder", directory: dir })
  })

  it.each([
    ["the permission is refused", left, dir, false],
    ["there is no checkpoint", null, dir, true],
    ["there is no folder", left, null, true]
  ] as const)("Resume does nothing when %s", async (_name, cp, folder, granted) => {
    checkpoint.readExportCheckpoint.mockReturnValue(cp)
    svc.getLastExportFolder.mockResolvedValue(folder)
    ensureHandlePermission.mockResolvedValue(granted)
    await pressResume(paused(), { kind: "folder" })
    await waitUntil(() => expect(svc.getLastExportFolder).toHaveBeenCalled())
    await Promise.resolve()
    expect(svc.exportImages).toHaveBeenCalledTimes(1)
  })
})
