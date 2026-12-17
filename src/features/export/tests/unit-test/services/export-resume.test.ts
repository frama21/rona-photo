/** An interrupted export batch is offered for resuming once its project is open, and picks up from its first unfinished photo. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { FakeDir } from "@/test/fake-dir"
import { resetStore } from "@/test/store-test-utils"
import type { ExportSettings } from "@/core/entities/preset"
import type { ExportCheckpoint, ExportDestination } from "@/features/export/types"

interface ToastOptions {
  title: string
  description?: string
  duration?: number
  action?: { label: string; onClick: () => void }
}
const toast = vi.fn<(options: ToastOptions) => number>(() => 1)
const addReadyExport = vi.fn<(jobId: string, file: File) => void>()
const executeExport = vi.fn<(...args: unknown[]) => Promise<void>>(async () => undefined)
const getLastExportFolder = vi.fn(async () => "last-folder" as unknown as FileSystemDirectoryHandle)

await mockModule("@/shared/components/ui", async original => ({ ...original, toast }))
await mockModule("@/shared/components/export-queue", async original => ({ ...original, addReadyExport }))
await mockModule("@/features/export/helpers", async original => ({ ...original, executeExport }))
await mockModule("@/features/export/services/export.service", async original => ({
  ...original,
  getLastExportFolder
}))

import { watchExportResume } from "@/features/export/services/export-resume.service"
import { readExportCheckpoint, writeExportCheckpoint } from "@/features/export/services/export-checkpoint.service"
import { EXPORT_OUT_DIR } from "@/core/storage/constants"
import { UNFINISHED_EXPORT_KEY } from "@/shared/constants"
import { t } from "@/shared/i18n"

const settings = { format: "jpeg", quality: 80 } as ExportSettings
const checkpoint = (over: Partial<ExportCheckpoint> = {}): ExportCheckpoint => ({
  jobId: "job-1",
  remaining: ["b", "c"],
  total: 3,
  settings,
  destinationKind: "downloads",
  written: { b: "x" } as never,
  ...over
})
const shown = () => toast.mock.calls[0]![0]
/** Presses the toast's button and waits until the export it starts has been handed over. */
const resume = async () => {
  shown().action!.onClick()
  await waitUntil(() => expect(executeExport).toHaveBeenCalled())
}

beforeEach(() => {
  toast.mockClear()
  addReadyExport.mockClear()
  executeExport.mockClear()
  sessionStorage.clear()
  resetStore(["a", "b", "c"])
})
afterEach(() => {
  unstubAllGlobals()
  writeExportCheckpoint(null)
})

describe("watchExportResume — the offer", () => {
  it("offers nothing without a checkpoint", () => {
    watchExportResume()
    expect(toast).not.toHaveBeenCalled()
  })

  it("offers to resume at once when the project is open, counting the photos left", () => {
    writeExportCheckpoint(checkpoint())
    watchExportResume()
    expect(toast).toHaveBeenCalledTimes(1)
    expect(shown()).toMatchObject({
      type: "warning",
      title: t("export.resume.title"),
      description: t("export.resume.note", { count: 2 }),
      duration: 0
    })
    expect(shown().action!.label).toBe(t("export.resume.action"))
  })

  it("adds the last phase of a crashed batch to the notice and clears the running marker", () => {
    writeExportCheckpoint(checkpoint())
    sessionStorage.setItem(UNFINISHED_EXPORT_KEY, JSON.stringify({ jobId: "job-1", lastPhase: "encode" }))
    watchExportResume()
    expect(shown().description).toBe(
      `${t("export.resume.note", { count: 2 })} ${t("app.export-crash.note", { phase: "encode" })}`
    )
    expect(sessionStorage.getItem(UNFINISHED_EXPORT_KEY)).toBeNull()
  })

  it("names the start when the crashed batch had not reached a phase", () => {
    writeExportCheckpoint(checkpoint())
    sessionStorage.setItem(UNFINISHED_EXPORT_KEY, JSON.stringify({ jobId: "job-1" }))
    watchExportResume()
    expect(shown().description).toContain(t("app.export-crash.note", { phase: "start" }))
  })

  it("waits for the batch's project to be opened, then offers once", () => {
    resetStore(["z"])
    writeExportCheckpoint(checkpoint())
    watchExportResume()
    expect(toast).not.toHaveBeenCalled()
    resetStore(["c"])
    expect(toast).toHaveBeenCalledTimes(1)
    resetStore(["c", "d"])
    expect(toast).toHaveBeenCalledTimes(1)
  })
})

describe("watchExportResume — resuming", () => {
  it("restarts from the first unfinished photo with what was already written", async () => {
    writeExportCheckpoint(checkpoint())
    watchExportResume()
    await resume()
    const [records, used, destination, jobId, , written] = executeExport.mock.calls[0]!
    expect((records as { id: string }[]).map(r => r.id)).toEqual(["b", "c"])
    expect(used).toEqual(settings)
    expect(destination).toEqual({ kind: "downloads" } satisfies ExportDestination)
    expect(jobId).toBe("job-1")
    expect(written).toEqual({ b: "x" })
  })

  it("skips photos that left the catalog", async () => {
    writeExportCheckpoint(checkpoint({ remaining: ["a", "gone"] }))
    watchExportResume()
    await resume()
    expect((executeExport.mock.calls[0]![0] as { id: string }[]).map(r => r.id)).toEqual(["a"])
  })

  it("exports nothing and clears the checkpoint when every photo of the batch has left the catalog", async () => {
    writeExportCheckpoint(checkpoint())
    watchExportResume()
    resetStore(["z"])
    shown().action!.onClick()
    await waitUntil(() => expect(readExportCheckpoint()).toBeNull())
    expect(executeExport).not.toHaveBeenCalled()
  })

  it("asks again for the folder a folder export was writing to", async () => {
    writeExportCheckpoint(checkpoint({ destinationKind: "folder" }))
    watchExportResume()
    await resume()
    expect(getLastExportFolder).toHaveBeenCalled()
    expect(executeExport.mock.calls[0]![2]).toEqual({ kind: "folder", directory: "last-folder" })
  })

  it("re-lists the files a share batch had finished so they stay shareable", async () => {
    const root = new FakeDir()
    const out = await root.getDirectoryHandle(EXPORT_OUT_DIR, { create: true })
    const job = await out.getDirectoryHandle("job-1", { create: true })
    job.put("one.jpg", "1")
    job.put("two.jpg", "2")
    await job.getDirectoryHandle("nested", { create: true })
    Object.assign(job, {
      async *values() {
        for (const name of job.files.keys()) yield await job.getFileHandle(name)
        yield job.dirs.get("nested")
      }
    })
    stubGlobal("navigator", { storage: { getDirectory: async () => root } })
    writeExportCheckpoint(checkpoint({ destinationKind: "share" }))
    watchExportResume()
    await resume()
    expect(addReadyExport.mock.calls.map(([id, file]) => [id, file.name])).toEqual([
      ["job-1", "one.jpg"],
      ["job-1", "two.jpg"]
    ])
    expect(executeExport.mock.calls[0]![2]).toEqual({ kind: "share" })
  })

  it("resumes a share batch even when none of its outputs can be listed", async () => {
    stubGlobal("navigator", { storage: { getDirectory: async () => new FakeDir() } })
    writeExportCheckpoint(checkpoint({ destinationKind: "share" }))
    watchExportResume()
    await resume()
    expect(addReadyExport).not.toHaveBeenCalled()
    expect(executeExport).toHaveBeenCalledTimes(1)
  })
})

describe("the checkpoint it reads", () => {
  it("stays stored until the batch ends, so a second reload can offer it again", () => {
    writeExportCheckpoint(checkpoint())
    watchExportResume()
    expect(readExportCheckpoint()?.jobId).toBe("job-1")
  })
})
