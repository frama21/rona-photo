/** Exports that meet each other, a project switch, a removed photo, or the originals themselves. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import type { ExportSettings } from "@/core/entities/preset"
import type { PhotoExportJob, PhotoExportResult } from "@/core/export/types"
import { FakeDir } from "../../../../../test/fake-dir"
import { makeImageRecord } from "../../../../../test/factories"

const kv = new Map<string, unknown>()
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    kv: { get: async (k: string) => kv.get(k), set: async (k: string, v: unknown) => void kv.set(k, v) },
    readAsset: async () => null
  }
}))

/** The worker stand-in: every photo waits in `jobs` until the test lets it finish. */
interface Job {
  name: string
  source: Promise<string>
  cancelled: boolean
  finish: (text?: string) => Promise<void>
  fail: () => void
}
const worker = { jobs: [] as unknown[], disposed: 0 }
const jobs = worker.jobs as Job[]
await mockModule("@/features/export/services/export-worker-client.service", async () => {
  const { ExportPhotoError } = await import("../../../services/export-photo-error.service")
  return {
    disposeExportWorker: () => void worker.disposed++,
    exportPhotoInWorker: (job: PhotoExportJob) => {
      let resolve!: (r: PhotoExportResult) => void
      let reject!: (e: Error) => void
      const done = new Promise<PhotoExportResult>((res, rej) => ((resolve = res), (reject = rej)))
      const handle = job.target.kind === "handle" ? job.target.handle : null
      const entry: Job = {
        name: handle ? handle.name : (job.target as { fileName: string }).fileName,
        source: (job.source as Blob).text(),
        cancelled: false,
        finish: async (text = "export") => {
          const w = await handle?.createWritable()
          await w?.write(text)
          await w?.close()
          resolve({ file: new Blob([text]), width: 1, height: 1, backend: "webgl2" } as never)
        },
        fail: () => reject(new ExportPhotoError("decode"))
      }
      jobs.push(entry)
      return {
        done,
        cancel: () => {
          entry.cancelled = true
          reject(new ExportPhotoError("cancelled"))
        }
      }
    }
  }
})

import { useAppStore } from "@/app/stores"
import { dirHandles } from "@/shared/services/catalog/services/project-registry.service"
import { buildFileName, exportImages, readExportCheckpoint } from "../../../services"

const settings = (over: Partial<ExportSettings> = {}) =>
  ({
    format: "jpeg",
    quality: 90,
    bitDepth: 8,
    resizeMode: "original",
    namingTemplate: "{OriginalName}",
    metadata: "none",
    includeLocation: false,
    watermark: { enabled: false },
    ...over
  }) as unknown as ExportSettings

let folder: FakeDir
const photos = () => useAppStore.getState().catalog.images
const running = () => useAppStore.getState().status.operations.filter(o => o.state === "running")
/** The n-th photo handed to the worker. */
const job = (n: number) =>
  waitUntil(() => {
    expect(jobs.length).toBeGreaterThan(n)
    return jobs[n]
  })

function open(id: string, dir: FakeDir, records = [makeImageRecord("a"), makeImageRecord("b")]) {
  dirHandles.set(id, dir.handle)
  useAppStore.getState().catalog.setProject({
    id,
    name: id,
    mode: "directory",
    settings: { mode: "directory", previewResolution: 1920, writeSidecars: false },
    createdAt: "",
    images: records,
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: []
  } as never)
}

beforeEach(() => {
  jobs.length = 0
  worker.disposed = 0
  kv.clear()
  sessionStorage.clear()
  useAppStore.setState(useAppStore.getInitialState(), true)
  folder = new FakeDir("Photos")
  folder.put("a.jpg", "original a")
  folder.put("b.jpg", "original b")
  open("p1", folder)
})

describe("6: exports at the same time", () => {
  it("a second export waits for the first one and both finish", async () => {
    const first = exportImages(photos().slice(0, 1), settings())
    const second = exportImages(photos().slice(1), settings())
    await job(0)
    expect(running()).toHaveLength(2)
    expect(running()[1].label).toMatch(/waiting/i)
    expect(jobs).toHaveLength(1)
    expect(worker.disposed).toBe(0)
    await jobs[0].finish()
    expect((await first).exported).toBe(1)
    await (await job(1)).finish()
    expect((await second).exported).toBe(1)
    expect(running()).toHaveLength(0)
  })

  it("cancelling one leaves the other alone, whether it runs or waits", async () => {
    const first = exportImages(photos().slice(0, 1), settings())
    const second = exportImages(photos().slice(1), settings())
    const third = exportImages(photos().slice(1), settings())
    await job(0)
    useAppStore.getState().status.cancelOperation(running()[1].id)
    expect(jobs[0].cancelled).toBe(false)
    await jobs[0].finish()
    expect(await first).toMatchObject({ exported: 1, cancelled: false })
    expect(await second).toMatchObject({ exported: 0, cancelled: true })
    await job(1)
    useAppStore.getState().status.cancelOperation(running()[0].id)
    expect(await third).toMatchObject({ exported: 0, cancelled: true })
    expect(jobs).toHaveLength(2)
  })

  it("an export that breaks frees the queue, the worker and its status", async () => {
    const broken = exportImages(photos().slice(0, 1), settings({ namingTemplate: null as never }))
    await broken.catch(() => undefined)
    const next = exportImages(photos().slice(1), settings())
    await (await job(0)).finish()
    expect((await next).exported).toBe(1)
    expect(running()).toHaveLength(0)
  })

  it("switching projects does not change what is exported, nor where to", async () => {
    const other = new FakeDir("Other")
    other.put("b.jpg", "someone else's b")
    const run = exportImages(photos(), settings({ namingTemplate: "{OriginalName}-edit" }), { kind: "source" })
    await job(0)
    open("p2", other)
    await jobs[0].finish()
    const b = await job(1)
    expect(await b.source).toBe("original b")
    await b.finish("b edited")
    expect((await run).exported).toBe(2)
    expect(await folder.text("b-edit.jpg")).toBe("b edited")
    expect([...other.files.keys()]).toEqual(["b.jpg"])
  })
})

describe("8: a photo removed during its export", () => {
  it("is not written back into the shared catalog", async () => {
    const run = exportImages(photos(), settings({ namingTemplate: "{OriginalName}-edit" }), { kind: "source" })
    await job(0)
    useAppStore.setState(s => void (s.catalog.images = s.catalog.images.filter(i => i.id !== "a")))
    await jobs[0].finish()
    await (await job(1)).finish()
    await run
    const catalog = await folder.text(".creative-suite.json")
    expect(catalog).toContain("b-edit.jpg")
    expect(catalog).not.toContain("a-edit.jpg")
  })
})

describe("Z7: exporting never replaces an original", () => {
  /** Exports the first `n` photos and returns the names the worker wrote. */
  async function exportAll(
    records = photos(),
    ...rest: Parameters<typeof exportImages> extends [unknown, unknown, ...infer R] ? R : never
  ) {
    const from = jobs.length
    const run = exportImages(records, settings(), ...rest)
    for (let i = 0; i < records.length; i++) await (await job(from + i)).finish()
    const result = await run
    return { result, names: jobs.slice(from).map(j => j.name) }
  }

  it("next to the originals, the same name gets a number", async () => {
    const { result, names } = await exportAll(photos(), { kind: "source" })
    expect(names).toEqual(["a-1.jpg", "b-1.jpg"])
    expect(await folder.text("a.jpg")).toBe("original a")
    expect(result.written.map(w => w.path)).toEqual(["a-1.jpg", "b-1.jpg"])
  })

  it("a number already on disk is skipped", async () => {
    folder.put("a-1.jpg", "kept")
    expect((await exportAll(photos().slice(0, 1), { kind: "source" })).names).toEqual(["a-2.jpg"])
    expect(await folder.text("a-1.jpg")).toBe("kept")
  })

  it("an original no longer on disk keeps its name free", async () => {
    await folder.removeEntry("a.jpg")
    useAppStore.setState(s => void (s.catalog.images[1].fileName = "a.jpg"))
    const { names } = await exportAll(photos().slice(1), { kind: "source" })
    expect(names).toEqual(["a-1.jpg"])
  })

  it("a chosen folder that holds the originals is recognised by name and size (browser-storage projects)", async () => {
    dirHandles.delete("p1")
    useAppStore.setState(s => {
      s.catalog.projectMode = "opfs"
      s.catalog.images[0].fileName = "A.JPG"
      s.catalog.images[0].fileSize = "original a".length
    })
    const records = photos().slice(0, 1)
    const { storage } = await import("@/core/storage/services/storage.service")
    vi.spyOn(storage, "readAsset").mockResolvedValue(new Blob(["copy"]))
    folder.files.set("A.jpg", folder.files.get("a.jpg")!)
    const { names } = await exportAll(records, { kind: "folder", directory: folder.handle })
    expect(names).toEqual(["A-1.jpg"])
  })

  it("an older export of the same name is still replaced", async () => {
    const out = new FakeDir("Out")
    out.put("a.jpg", "an older export")
    expect((await exportAll(photos().slice(0, 1), { kind: "folder", directory: out.handle })).names).toEqual([
      "a.jpg"
    ])
    expect(await out.text("a.jpg")).toBe("export")
  })

  it("two photos of the same name in one batch both get a file", async () => {
    useAppStore.setState(s => {
      s.catalog.images[0].fileName = "IMG_1.jpg"
      s.catalog.images[1].fileName = "IMG_1.jpg"
    })
    const out = new FakeDir("Out")
    expect((await exportAll(photos(), { kind: "folder", directory: out.handle })).names).toEqual([
      "IMG_1.jpg",
      "IMG_1-1.jpg"
    ])
    expect((await exportAll(photos())).names).toEqual(["IMG_1.jpg", "IMG_1-1.jpg"]) // downloads too
  })

  it("a resumed batch does not write over what it finished before", async () => {
    useAppStore.setState(s => {
      s.catalog.images[0].fileName = "IMG_1.jpg"
      s.catalog.images[1].fileName = "IMG_1.jpg"
    })
    const out = new FakeDir("Out")
    const destination = { kind: "folder" as const, directory: out.handle }
    const interrupted = exportImages(photos(), settings(), destination)
    await (await job(0)).finish("first")
    await job(1)
    const cp = readExportCheckpoint()!
    expect(cp.remaining).toEqual(["b"])
    useAppStore.getState().status.cancelOperation(running()[0].id)
    await interrupted
    out.put("IMG_1-1.jpg", "") // what a killed tab leaves of the photo it was writing
    const run = exportImages(photos().slice(1), cp.settings, destination, cp.jobId, undefined, cp.written)
    await (await job(2)).finish("second")
    await run
    expect(await out.text("IMG_1.jpg")).toBe("first")
    expect(await out.text("IMG_1-1.jpg")).toBe("second")
  })

  it("a failed export leaves the older file of that name in place", async () => {
    const out = new FakeDir("Out")
    out.put("a.jpg", "an older export")
    const run = exportImages(photos().slice(0, 1), settings(), { kind: "folder", directory: out.handle })
    ;(await job(0)).fail()
    expect((await run).failed).toHaveLength(1)
    expect(await out.text("a.jpg")).toBe("an older export")
  })

  it("a failed export leaves no empty file behind", async () => {
    const out = new FakeDir("Out")
    const run = exportImages(photos().slice(0, 1), settings(), { kind: "folder", directory: out.handle })
    ;(await job(0)).fail()
    await run
    expect([...out.files.keys()]).toEqual([])
    expect(buildFileName("{OriginalName}", photos()[0], 1, "jpeg")).toBe("a.jpg")
  })
})
