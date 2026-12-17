/** Export service: remembered settings and folder, delivery of finished files (download, share), notification. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { stubGetter, stubGlobal, unstubAllGlobals } from "@/test/globals"
import { FakeDir } from "../../../../../test/fake-dir"
import { resetStore } from "../../../../../test/store-test-utils"
import type { ExportSettings } from "@/core/entities/preset"
import type { PhotoExportJob } from "@/core/export/types"

const kv = new Map<string, unknown>()
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    kv: { get: async (k: string) => kv.get(k), set: async (k: string, v: unknown) => void kv.set(k, v) },
    readAsset: async () => new Blob(["original"]),
    writeProjectDB: async () => ({ backedUp: true })
  }
}))
const downloadBlob = vi.fn<(blob: Blob, name: string) => void>()
await mockModule("@/shared/helpers/file-dialogs.helpers", () => ({ downloadBlob }))

/** The worker stand-in: finishes a photo at once, or keeps it until cancelled. */
const worker = { hold: false, opfs: new FakeDir() }
await mockModule("@/features/export/services/export-worker-client.service", async () => {
  const { ExportPhotoError } = await import("../../../services/export-photo-error.service")
  return {
    disposeExportWorker: () => undefined,
    exportPhotoInWorker: (job: PhotoExportJob) => {
      const name = (job.target as { fileName: string }).fileName
      let cancel!: () => void
      const done = new Promise((resolve, reject) => {
        cancel = () => reject(new ExportPhotoError("cancelled"))
        if (worker.hold) return
        // Like the real worker: the file lands in browser storage under the batch's folder
        void (async () => {
          const out = await worker.opfs.getDirectoryHandle(".export-out", { create: true })
          const batchDir = await out.getDirectoryHandle(job.jobId, { create: true })
          await (await (await batchDir.getFileHandle(name, { create: true })).createWritable()).close()
          resolve({ file: new File(["out"], name), width: 1, height: 1, backend: "webgl2" })
        })()
      })
      return { done, cancel }
    }
  }
})

import { useAppStore } from "@/app/stores"
import { cancelExportQueue } from "@/shared/components/export-queue/services"
import { useExportQueueStore } from "@/shared/components/export-queue/stores"
import { LAST_EXPORT_DIR_KEY, LAST_SETTINGS_KEY } from "../../../constants"
import { canPickExportFolder, exportImages, getLastExportFolder, getLastExportSettings } from "../../../services"

const settings = {
  format: "jpeg",
  quality: 90,
  bitDepth: 8,
  resizeMode: "original",
  namingTemplate: "{OriginalName}",
  metadata: "copyright",
  includeLocation: false,
  watermark: { enabled: false }
} as unknown as ExportSettings
const photos = () => useAppStore.getState().catalog.images

/** The "wait 60 s, then delete the download from OPFS" timers, collected instead of waited for. */
const cleanups: Array<() => void> = []
let opfs: FakeDir

beforeEach(() => {
  kv.clear()
  cleanups.length = 0
  worker.hold = false
  downloadBlob.mockClear()
  resetStore(["a", "b"])
  opfs = worker.opfs = new FakeDir()
  const realSetTimeout = globalThis.setTimeout
  stubGlobal("setTimeout", (fn: () => void, ms?: number, ...rest: unknown[]) =>
    ms === 60_000 ? cleanups.push(fn) : realSetTimeout(fn, ms, ...rest)
  )
  stubGetter(navigator, "storage", () => ({ getDirectory: async () => opfs, estimate: async () => ({}) }))
})
afterEach(() => {
  unstubAllGlobals()
  useExportQueueStore.setState(useExportQueueStore.getInitialState(), true)
})

describe("what the export remembers", () => {
  it("returns the settings and the folder of the last export, or null when there was none", async () => {
    expect(await getLastExportSettings()).toBeNull()
    expect(await getLastExportFolder()).toBeNull()
    const dir = new FakeDir("out")
    kv.set(LAST_SETTINGS_KEY, settings)
    kv.set(LAST_EXPORT_DIR_KEY, dir)
    expect(await getLastExportSettings()).toBe(settings)
    expect(await getLastExportFolder()).toBe(dir as unknown as FileSystemDirectoryHandle)
  })

  it("offers a folder only where the browser can pick one", () => {
    stubGlobal("showDirectoryPicker", undefined)
    expect(canPickExportFolder()).toBe(false)
    stubGlobal("showDirectoryPicker", () => undefined)
    expect(canPickExportFolder()).toBe(true)
  })
})

describe("delivery of finished files", () => {
  it("downloads each file and deletes its copy in browser storage a minute later", async () => {
    const result = await exportImages(photos().slice(0, 1), settings, { kind: "downloads" })
    expect(result.failed).toEqual([])
    expect(result.exported).toBe(1)
    expect(downloadBlob).toHaveBeenCalledTimes(1)
    expect(downloadBlob.mock.calls[0][1]).toBe("a.jpg")
    expect(cleanups).toHaveLength(1)
    const batchDir = [...(await opfs.getDirectoryHandle(".export-out")).dirs.values()][0]
    expect([...batchDir.files.keys()]).toEqual(["a.jpg"])
    cleanups[0]()
    await waitUntil(() => expect([...batchDir.files.keys()]).toEqual([]))
  })

  it("keeps going when the copy to delete is already gone", async () => {
    stubGetter(navigator, "storage", () => ({
      getDirectory: async () => {
        throw new Error("gone")
      },
      estimate: async () => ({})
    }))
    await exportImages(photos().slice(0, 1), settings, { kind: "downloads" })
    expect(() => cleanups[0]()).not.toThrow()
    await new Promise(r => setImmediate(r))
  })

  it("queues each file for the share sheet instead of downloading, and the sheet's cancel stops the batch", async () => {
    const result = await exportImages(photos(), settings, { kind: "share" })
    expect(result.exported).toBe(2)
    expect(downloadBlob).not.toHaveBeenCalled()
    expect(useExportQueueStore.getState().ready.map(r => r.fileName)).toEqual(["a.jpg", "b.jpg"])

    useExportQueueStore.setState(useExportQueueStore.getInitialState(), true)
    worker.hold = true
    const run = exportImages(photos(), settings, { kind: "share" })
    await waitUntil(() => expect(useExportQueueStore.getState().running).toBe(true))
    await waitUntil(() =>
      expect(useAppStore.getState().status.operations.some(o => o.state === "running")).toBe(true)
    )
    await new Promise(r => setTimeout(r, 20))
    cancelExportQueue()
    const cancelled = await run
    expect(cancelled.cancelled).toBe(true)
    expect(cancelled.exported).toBe(0)
  })
})

describe("notification when the tab was hidden", () => {
  /** A Notification stand-in that records what is shown. */
  function stubNotification(permission: string) {
    const shown: Array<[string, NotificationOptions | undefined]> = []
    stubGlobal(
      "Notification",
      class {
        static permission = permission
        constructor(title: string, options?: NotificationOptions) {
          shown.push([title, options])
        }
      }
    )
    return shown
  }

  it("tells the user the batch is done when they opted in and the tab is hidden", async () => {
    const shown = stubNotification("granted")
    stubGetter(document, "hidden", () => true)
    useAppStore.setState(s => void (s.ui.notifyOnExport = true))
    await exportImages(photos(), settings, { kind: "downloads" })
    expect(shown).toHaveLength(1)
    expect(shown[0][0]).toBe("Export complete")
    expect(shown[0][1]?.body).toContain("2")
  })

  it("stays silent when the user did not opt in", async () => {
    const shown = stubNotification("granted")
    stubGetter(document, "hidden", () => true)
    await exportImages(photos(), settings, { kind: "downloads" })
    expect(shown).toHaveLength(0)
  })
})
