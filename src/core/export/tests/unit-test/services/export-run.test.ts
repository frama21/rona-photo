/** The export engine alone: photos in, files out, everything else asked of the caller (ADR-0058). */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import type { ImageRecord } from "../../../../entities/image-record/types/image-record.types"
import type { ExportSettings } from "../../../../entities/preset/types/preset.types"
import type { ExportRun, ExportRunHooks } from "../../../types/export-run.types"
import type { PhotoExportJob } from "../../../types/export-job.types"
import { buildFileName } from "../../../helpers/export-file-name.helpers"
import { rawDecodeFailed } from "../../../../codecs/decode/services/raw-failures.service"
import { ExportPhotoError } from "../../../services/export-photo-error.service"
import { exportAhead, inExportTurn, runExportBatch } from "../../../services/export-run.service"
import { openExportSite } from "../../../services/export-target.service"
import { makeImageRecord } from "../../../../../test/factories"

await mockModule("@/core/storage/services/storage.service", () => ({ storage: { readAsset: async () => null } }))

const settings = {
  format: "jpeg",
  namingTemplate: "{OriginalName}-{Sequence}",
  metadata: "none",
  includeLocation: false,
  watermark: { enabled: false }
} as unknown as ExportSettings

let log: string[]
let jobs: PhotoExportJob[]
let outcome: Record<string, "ok" | "fail">

const hooks = (over: Partial<ExportRunHooks> = {}): ExportRunHooks => ({
  exportPhoto: job => {
    jobs.push(job)
    const done =
      outcome[job.imageId] === "fail"
        ? Promise.reject(new ExportPhotoError("decode"))
        : Promise.resolve({
            file: new Blob(["x"]),
            width: 1,
            height: 1,
            backend: "cpu",
            fromEmbeddedPreview: false
          })
    return { done, cancel: () => undefined }
  },
  dispose: () => void log.push("dispose"),
  prepare: async image => ({ image, missing: image.id === "b" }),
  trace: image => ({ record: () => undefined, finish: status => void log.push(`${image.id} ${status}`) }),
  progress: () => undefined,
  deliver: async (_file, path) => void log.push(`deliver ${path}`),
  done: () => undefined,
  failed: async image => (log.push(`failed ${image.id}`), false),
  advance: id => void log.push(`advance ${id}`),
  ...over
})

async function run(images: ImageRecord[], signal = new AbortController().signal): Promise<ExportRun> {
  return {
    images,
    projectId: "p1",
    jobId: "job",
    settings,
    site: await openExportSite({ kind: "downloads" }, null, images),
    signal,
    gpuBackend: "auto",
    hints: {},
    sources: {
      original: async image => new Blob([`original ${image.id}`]),
      maskBitmap: async () => null,
      lut: async () => null,
      watermark: async () => null,
      grainSeed: () => 7
    },
    result: { exported: 0, cancelled: false, written: [] }
  }
}

const photos = [makeImageRecord("a"), makeImageRecord("b")]

beforeEach(() => {
  log = []
  jobs = []
  outcome = {}
})

describe("runExportBatch", () => {
  it("builds each job from the caller's sources, names the file and reports what it wrote", async () => {
    const batch = await run(photos)
    await runExportBatch(batch, hooks())
    expect(jobs.map(j => [j.imageId, j.grainSeed, j.target])).toEqual([
      ["a", 7, { kind: "opfs", fileName: "a-001.jpg" }],
      ["b", 7, { kind: "opfs", fileName: "b-002.jpg" }]
    ])
    expect(batch.result).toMatchObject({ exported: 2, cpuFallback: 2, matchMissing: 1, cancelled: false })
    expect(batch.result.written.map(w => w.path)).toEqual(["a-001.jpg", "b-002.jpg"])
    expect(log).toEqual([
      "deliver a-001.jpg",
      "a ok",
      "advance a",
      "deliver b-002.jpg",
      "b ok",
      "advance b",
      "dispose"
    ])
  })

  it("forwards band progress and counts photos exported from an embedded preview", async () => {
    const batch = await run(photos.slice(0, 1))
    const progress = vi.fn()
    const traced: unknown[] = []
    await runExportBatch(
      batch,
      hooks({
        progress,
        trace: () => ({ record: e => void traced.push(e), finish: () => undefined }),
        exportPhoto: (_job, _transfer, callbacks) => {
          callbacks.onProgress({ band: 1, bands: 4 })
          return {
            done: Promise.resolve({
              file: new Blob(["x"]),
              width: 1,
              height: 1,
              backend: "webgpu",
              fromEmbeddedPreview: true
            }),
            cancel: () => undefined
          }
        }
      })
    )
    expect(progress.mock.calls).toEqual([
      [0, 0.25],
      [0, 1]
    ])
    expect(batch.result.embeddedPreview).toBe(1)
    expect(["a", "b"].filter(rawDecodeFailed)).toHaveLength(1) // not decoded again this session
    expect(batch.result.cpuFallback).toBeUndefined()
    expect(traced).toContainEqual(expect.objectContaining({ warning: "embedded-preview-source" }))
  })

  it("goes on after a failed photo, and pauses when the caller says so", async () => {
    outcome.a = "fail"
    await runExportBatch(await run(photos), hooks())
    expect(log.slice(0, 3)).toEqual(["a failed", "failed a", "advance a"])
    log = []
    const paused = await run(photos)
    await runExportBatch(paused, hooks({ failed: async () => true }))
    expect(paused.result).toMatchObject({ paused: true, exported: 0 })
    expect(log).toEqual(["a failed", "dispose"])
  })

  it("stops when the batch is cancelled", async () => {
    const controller = new AbortController()
    const batch = await run(photos, controller.signal)
    await runExportBatch(batch, hooks({ done: () => controller.abort() }))
    expect(batch.result).toMatchObject({ exported: 1, cancelled: true })
    expect(jobs).toHaveLength(1)
  })

  it("releases the worker when the batch breaks", async () => {
    const batch = await run(photos)
    batch.settings = { ...settings, namingTemplate: null as never }
    await expect(runExportBatch(batch, hooks())).rejects.toThrow()
    expect(log).toEqual(["dispose"])
  })
})

describe("inExportTurn", () => {
  it("runs one export at a time and says whether another is ahead", async () => {
    let finish = (): void => undefined
    const order: string[] = []
    expect(exportAhead()).toBe(false)
    const first = inExportTurn(() => new Promise<void>(res => ((finish = res), order.push("first"))))
    expect(exportAhead()).toBe(true)
    const second = inExportTurn(async () => void order.push("second"))
    await new Promise(r => setTimeout(r))
    expect(order).toEqual(["first"])
    finish()
    await Promise.all([first, second])
    expect(order).toEqual(["first", "second"])
    expect(exportAhead()).toBe(false)
  })
})

describe("buildFileName", () => {
  it("fills the template and keeps one path segment", () => {
    const image = makeImageRecord("a", { fileName: "../x.CR2" })
    expect(buildFileName("{OriginalName}-{Sequence}", image, 3, "tiff")).toBe(".._x-003.tif")
  })
})
