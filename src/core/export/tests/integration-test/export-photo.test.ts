/** The whole per-photo pipeline with real planning, tiling, finishing and encoders; decoder and GPU are replaced. */
import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"
import "@/test/node-env"
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import createRonaJpeg from "../../../codecs/encode/vendor/jpeg-turbo/rona-jpeg.mjs"
import { exportPhoto, ExportJobError } from "../../services/export-photo.service"
import { memoryTileBacking, SourceTileCache } from "../../services/source-tile-cache.service"
import { createDefaultEditSettings } from "../../../entities/edit-settings/helpers/defaults.helpers"
import type { ExportSettings } from "../../../entities/preset/types/preset.types"
import type { PhotoExportHooks, PhotoExportJob } from "../../types/export-job.types"
import type { ExportPhaseEvent } from "../../types/export-trace.types"
import type { TileRect } from "../../../render/types/tile.types"

const m = { decode: vi.fn(), create: vi.fn(), extractExif: vi.fn() }
await mockModule("@/core/export/services/source-decode.service", () => ({ decodeIntoCache: m.decode }))
await mockModule("@/core/export/services/tile-renderer.service", () => ({ createTileRenderer: m.create }))
await mockModule("@/core/codecs/exif/helpers/extract-exif.helpers", () => ({ extractExif: m.extractExif }))
await mockModule<typeof import("@/core/codecs/encode/services/streaming-jpeg.service")>(
  "@/core/codecs/encode/services/streaming-jpeg.service",
  async orig => {
    // Taken now: `orig` is a live namespace, so after the mock is installed `orig.createJpegEncoder` is this wrapper.
    const realCreate = orig.createJpegEncoder
    const wasmBinary = readFileSync("src/core/codecs/encode/vendor/jpeg-turbo/rona-jpeg.wasm")
    return {
      createJpegEncoder: (sink: Parameters<typeof realCreate>[0]) =>
        realCreate(sink, () => createRonaJpeg({ wasmBinary }))
    }
  }
)

const W = 40
const H = 300 // more than one band (128 rows)

/** A backend whose output is a flat colour, 8- or 16-bit. */
function renderer(backend: string, over: Record<string, unknown> = {}) {
  let rect: TileRect = { x: 0, y: 0, width: 0, height: 0 }
  return {
    backend,
    highBitDepth: true,
    setSource: () => undefined,
    resize: () => undefined,
    renderTile: (_s: unknown, _m: unknown, _g: unknown, spec: { rect: TileRect }) => (rect = spec.rect),
    readTile: async (depth: 8 | 16) => {
      const out = new (depth === 16 ? Uint16Array : Uint8Array)(rect.width * rect.height * 4)
      for (let i = 0; i < out.length; i += 4)
        out.set(depth === 16 ? [1000, 2000, 3000, 65535] : [200, 100, 50, 255], i)
      return out as Uint8Array | Uint16Array | null
    },
    dispose: vi.fn(),
    ...over
  }
}

let cacheDisposed: ReturnType<typeof vi.fn>

/** The decoder: an all-black source of the given size. */
function decodes(width = W, height = H, over: Record<string, unknown> = {}) {
  m.decode.mockImplementation(async () => {
    const cache = new SourceTileCache(width, height, 4, memoryTileBacking(), cacheDisposed as () => Promise<void>)
    await cache.writeImage(new Uint8Array(width * height * 4))
    return { cache, kind: "rgba8", fromEmbeddedPreview: false, ...over }
  })
}

const settings = (over: Partial<ExportSettings> = {}) =>
  ({
    format: "png",
    quality: 90,
    colorSpace: "srgb",
    resizeMode: "original",
    resizeValue: 0,
    sharpenFor: "none",
    metadata: "none",
    watermark: { enabled: false },
    ...over
  }) as unknown as ExportSettings

const job = (over: Partial<PhotoExportJob> = {}) =>
  ({
    jobId: "j",
    imageId: "i",
    source: new Blob(["x"]),
    sourceName: "a.jpg",
    sourceFormat: "image",
    sourceWidth: W,
    sourceHeight: H,
    editSettings: createDefaultEditSettings(),
    masks: [],
    aiMaskBitmaps: [],
    lut: null,
    watermarkBlob: null,
    settings: settings(),
    grainSeed: 1,
    originalForExif: null,
    exifSource: null,
    gpuBackend: "auto",
    sourcePpi: 254,
    hints: { coarsePointer: false, isIOS: false },
    target: { kind: "opfs", fileName: "a.png" },
    ...over
  }) as PhotoExportJob

let phases: ExportPhaseEvent[]
let progress: Array<[number, number]>
const hooks = (over: Partial<PhotoExportHooks> = {}): PhotoExportHooks => ({
  onPhase: e => phases.push(e),
  onProgress: p => progress.push([p.band, p.bands]),
  signal: new AbortController().signal,
  ...over
})

const bytesOf = async (file: Blob) => Buffer.from(await file.arrayBuffer())

/** A PNG's chunks, in file order. */
function chunks(png: Buffer): Array<{ type: string; data: Buffer }> {
  const out = []
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at)
    out.push({ type: png.toString("latin1", at + 4, at + 8), data: png.subarray(at + 8, at + 8 + length) })
    at += 12 + length
  }
  return out
}

/** A desktop with 16 GB and these GPU backends. */
function desktop(gpu: { webgpu?: boolean; deviceMemory?: number; quota?: number } = {}) {
  stubGlobal("navigator", {
    deviceMemory: gpu.deviceMemory ?? 16,
    storage: { estimate: async () => (gpu.quota === undefined ? {} : { quota: gpu.quota, usage: 0 }) },
    gpu: gpu.webgpu === false ? undefined : { requestAdapter: async () => ({ limits: {} }) }
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  phases = []
  progress = []
  cacheDisposed = vi.fn(async () => undefined)
  desktop()
  decodes()
  m.create.mockImplementation(async backend => renderer(backend))
})
afterEach(() => unstubAllGlobals())

describe("exportPhoto", () => {
  it("writes a PNG of the planned size, reports each phase and band, and releases everything", async () => {
    const r = renderer("webgpu")
    m.create.mockResolvedValue(r)
    const bitmap = { close: vi.fn() } as unknown as ImageBitmap
    const out = await exportPhoto(job({ aiMaskBitmaps: [{ id: "m", bitmap }] }), hooks())
    expect(out).toMatchObject({ width: W, height: H, backend: "webgpu", fromEmbeddedPreview: false })
    const png = chunks(await bytesOf(out.file))
    const ihdr = png[0].data
    expect([ihdr.readUInt32BE(0), ihdr.readUInt32BE(4), ihdr[8]]).toEqual([W, H, 8])
    expect(png.find(c => c.type === "pHYs")!.data.readUInt32BE(0)).toBe(10000) // 254 ppi per metre
    const rows = inflateSync(Buffer.concat(png.filter(c => c.type === "IDAT").map(c => c.data)))
    expect(rows.length / H).toBeGreaterThan(W * 3)
    expect(png.some(c => c.type === "iCCP")).toBe(false)
    expect(progress).toEqual([
      [1, 2],
      [2, 2]
    ])
    expect(phases.map(p => p.phase)).toEqual([
      "preflight",
      "decode",
      "cache-write",
      "globals",
      "render-band",
      "render-band",
      "render-band",
      "encode",
      "write"
    ])
    expect(phases.at(-1)!.error).toBeUndefined()
    expect(r.dispose).toHaveBeenCalled()
    expect(cacheDisposed).toHaveBeenCalled()
    expect(bitmap.close).toHaveBeenCalled()
  })

  it("writes 16-bit only when the device and the renderer both allow it", async () => {
    const depth = async () =>
      chunks(await bytesOf((await exportPhoto(job({ settings: settings({ bitDepth: 16 }) }), hooks())).file))[0]
        .data[8]
    expect(await depth()).toBe(16)
    m.create.mockImplementation(async backend => renderer(backend, { highBitDepth: false }))
    expect(await depth()).toBe(8)
    m.create.mockImplementation(async backend => renderer(backend))
    desktop({ deviceMemory: 4 })
    expect(await depth()).toBe(8)
  })

  it("embeds the ICC profile for wide gamut, but keeps TIFF sRGB", async () => {
    const png = await exportPhoto(job({ settings: settings({ colorSpace: "display-p3" }) }), hooks())
    expect(chunks(await bytesOf(png.file)).some(c => c.type === "iCCP")).toBe(true)
    const tiff = await exportPhoto(
      job({
        settings: settings({ format: "tiff", colorSpace: "display-p3" }),
        exifSource: { exif: {}, metadata: { copyright: "(c) Me" }, mode: "all", includeLocation: false }
      }),
      hooks()
    )
    const bytes = await bytesOf(tiff.file)
    expect(bytes.toString("latin1", 0, 2)).toBe("II")
    expect(bytes.includes("(c) Me")).toBe(true)
    expect(bytes.includes("ICC_PROFILE") || bytes.includes("acsp")).toBe(false)
    expect([...bytes.subarray(-3)]).toEqual([200, 100, 50]) // not converted
  })

  it("synthesises an Exif block for JPEG, or copies the original's segment verbatim", async () => {
    const jpeg = settings({ format: "jpeg" })
    const made = await exportPhoto(
      job({
        settings: jpeg,
        exifSource: { exif: {}, metadata: { copyright: "(c) Me" }, mode: "copyright", includeLocation: false }
      }),
      hooks()
    )
    const a = await bytesOf(made.file)
    expect([a[0], a[1]]).toEqual([0xff, 0xd8])
    expect(a.includes("Exif")).toBe(true)
    expect(a.includes("(c) Me")).toBe(true)

    const payload = Buffer.from("Exif\0\0ORIGINAL-BYTES", "latin1")
    const original = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, payload.length + 2]),
      payload,
      Buffer.from([0xff, 0xd9])
    ])
    const copied = await exportPhoto(job({ settings: jpeg, originalForExif: new Blob([original]) }), hooks())
    expect((await bytesOf(copied.file)).includes(payload)).toBe(true)
  })

  it("reads the PPI from the file when the catalog has none, else uses the fallback", async () => {
    const ppi = async () => {
      const png = chunks(await bytesOf((await exportPhoto(job({ sourcePpi: undefined }), hooks())).file))
      return Math.round(png.find(c => c.type === "pHYs")!.data.readUInt32BE(0) * 0.0254)
    }
    m.extractExif.mockResolvedValueOnce({ ppi: 96 })
    expect(await ppi()).toBe(96)
    m.extractExif.mockRejectedValueOnce(new Error("bad"))
    const fallback = await ppi()
    m.extractExif.mockResolvedValueOnce({})
    expect(await ppi()).toBe(fallback)
    expect(fallback).toBeGreaterThan(0)
  })

  it("re-plans with the decoded size", async () => {
    decodes(20, 10, { fromEmbeddedPreview: true })
    const out = await exportPhoto(job(), hooks())
    expect([out.width, out.height, out.fromEmbeddedPreview]).toEqual([20, 10, true])
  })

  it("starts the next backend when one cannot, and fails as unavailable when none can", async () => {
    m.create.mockImplementation(async backend => (backend === "cpu" ? renderer("cpu") : null))
    expect((await exportPhoto(job(), hooks())).backend).toBe("cpu")
    m.create.mockResolvedValue(null)
    await expect(exportPhoto(job(), hooks())).rejects.toHaveProperty("code", "unavailable")
  })

  it("after a lost context tries the same backend once, then the next one", async () => {
    const made: string[] = []
    const lost = { readTile: async () => null }
    m.create.mockImplementation(async backend => {
      made.push(backend)
      return renderer(backend, backend === "webgpu" ? lost : {})
    })
    const out = await exportPhoto(job(), hooks())
    expect(made).toEqual(["webgpu", "webgpu", "cpu"])
    expect(out.backend).toBe("cpu")
  })

  it("frees the replacement renderer when the photo is cancelled after a lost context", async () => {
    const made: ReturnType<typeof renderer>[] = []
    m.create.mockImplementation(async (backend: string) => {
      const r = renderer(backend, made.length === 0 ? { readTile: async () => null } : {})
      made.push(r)
      return r
    })
    const abort = new AbortController()
    const run = exportPhoto(job(), hooks({ signal: abort.signal, onProgress: () => abort.abort() }))
    await expect(run).rejects.toHaveProperty("code", "cancelled")
    expect(made.map(r => r.dispose.mock.calls.length)).toEqual([1, 1])
  })

  it("fails as render when every backend loses its context, and aborts the picked file", async () => {
    m.create.mockImplementation(async backend => renderer(backend, { readTile: async () => null }))
    const writable = { write: vi.fn(), close: vi.fn(), abort: vi.fn(async () => undefined) }
    const handle = { createWritable: async () => writable } as unknown as FileSystemFileHandle
    await expect(exportPhoto(job({ target: { kind: "handle", handle } }), hooks())).rejects.toHaveProperty(
      "code",
      "render"
    )
    expect(writable.abort).toHaveBeenCalled()
    expect(writable.close).not.toHaveBeenCalled()
    expect(phases.at(-1)).toMatchObject({ phase: "render-band", error: "render" })
    expect(cacheDisposed).toHaveBeenCalled()
  })

  it("stops as cancelled when the signal is aborted", async () => {
    const abort = new AbortController()
    abort.abort()
    await expect(exportPhoto(job(), hooks({ signal: abort.signal }))).rejects.toHaveProperty("code", "cancelled")
    expect(cacheDisposed).toHaveBeenCalled()
  })

  it("reports a decode failure as decode, or storage when the disk is the problem", async () => {
    m.decode.mockRejectedValueOnce(new Error("bad file"))
    await expect(exportPhoto(job(), hooks())).rejects.toHaveProperty("code", "decode")
    m.decode.mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"))
    await expect(exportPhoto(job(), hooks())).rejects.toHaveProperty("code", "storage")
  })

  it("refuses before decoding when storage is short", async () => {
    desktop({ quota: 100 })
    const failure = await exportPhoto(job({ sourceFormat: "raw" }), hooks()).catch(e => e)
    expect(failure).toBeInstanceOf(ExportJobError)
    expect(failure.code).toBe("storage")
    expect(m.decode).not.toHaveBeenCalled()
  })

  it("draws the watermark onto every band it touches", async () => {
    const { installFakeCanvas } = await import("../../../../test/export-fake-canvas")
    installFakeCanvas()
    const watermark = { enabled: true, text: "mark", position: "top-left", scale: 1, opacity: 100 }
    const tiff = await exportPhoto(
      job({ settings: settings({ format: "tiff", watermark: watermark as never }) }),
      hooks()
    )
    const bytes = await bytesOf(tiff.file)
    const rgb = bytes.subarray(bytes.length - W * H * 3)
    expect([...rgb.subarray((10 * W + 10) * 3, (10 * W + 10) * 3 + 3)]).toEqual([255, 255, 255])
    expect([...rgb.subarray(0, 3)]).toEqual([200, 100, 50])
  })
})
