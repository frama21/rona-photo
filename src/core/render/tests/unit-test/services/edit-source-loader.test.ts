/** The edit source loader reads for the project it is told is open, and keeps what it loaded. */
import { describe, it, expect, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { waitUntil } from "@/test/wait"

const readAsset = vi.fn(async (..._a: unknown[]) => new Blob(["jpg"]))
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...a) }
}))

import { EditSourceLoader } from "../../../services/edit-source-loader.service"
import { FakeImageData } from "../../../../../test/render-fake-canvas"

/** A loader with `projectId` open. */
const make = (projectId: string | null) =>
  new EditSourceLoader({
    projectId: () => projectId,
    record: () => undefined,
    previewSize: () => 1920,
    constrained: () => false,
    originalBlob: async () => null,
    setAsShot: vi.fn(),
    setEmbeddedPreview: vi.fn(),
    loadLinear: async () => null,
    trimLinear: async () => undefined,
    storeLook: async () => false,
    thumbnails: () => null
  })
const image = { id: "a", isRaw: false } as never

describe("EditSourceLoader", () => {
  it("has nothing without a project", async () => {
    expect(await make(null).load(image)).toBeNull()
    expect(await make(null).open(image)).toBeNull()
    expect(readAsset).not.toHaveBeenCalled()
  })

  it("reads the project's preview once, and frees it on dispose", async () => {
    const close = vi.fn()
    stubGlobal("createImageBitmap", async () => ({ width: 4, height: 2, close }))
    const loader = make("p")
    const first = await loader.load(image)
    expect(await loader.load(image)).toBe(first)
    expect(readAsset.mock.calls).toEqual([["p", "previews", "a.jpg", "preview"]])
    loader.dispose()
    expect(close).toHaveBeenCalledTimes(1)
    unstubAllGlobals()
  })
})

const color = { asShotKelvin: 5000, asShotTint: 0, baselineExposure: 0, camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1] }

describe("a cold or read-ahead RAW", () => {
  const raw = {
    id: "r",
    isRaw: true,
    fileName: "r.arw",
    mimeType: "image/x-sony-arw",
    dimensions: { width: 4, height: 2 }
  } as never
  const loader = (over: object = {}) =>
    new EditSourceLoader({
      projectId: () => "p",
      record: () => undefined,
      previewSize: () => 1920,
      constrained: () => false,
      originalBlob: async () => null,
      setAsShot: vi.fn(),
      setEmbeddedPreview: vi.fn(),
      loadLinear: async () => null,
      trimLinear: async () => undefined,
      storeLook: async () => false,
      thumbnails: () => null,
      ...over
    })

  it("is given up when aborted while its linear source is read", async () => {
    const abort = new AbortController()
    const loadLinear = vi.fn(async () => {
      abort.abort()
      return { kind: "linear" } as never
    })
    expect(await loader({ loadLinear }).open(raw, abort.signal)).toBeNull()
    expect(loadLinear).toHaveBeenCalledTimes(1)
  })

  it("closes the import preview when aborted while reading it", async () => {
    const abort = new AbortController()
    const close = vi.fn()
    stubGlobal("createImageBitmap", async () => {
      abort.abort()
      return { width: 4, height: 2, close }
    })
    expect(await loader().open(raw, abort.signal)).toBeNull()
    expect(close).toHaveBeenCalledTimes(1)
    unstubAllGlobals()
  })

  it("starts no half-size decode while a read-ahead of the same photo is running", async () => {
    stubGlobal("createImageBitmap", async () => ({ width: 4, height: 2, close: vi.fn() }))
    let release!: () => void
    const blocked = new Promise<null>(resolve => (release = () => resolve(null)))
    const originalBlob = vi.fn(() => blocked)
    readAsset.mockImplementation(async (...a: unknown[]) =>
      String(a[2]) === "r.jpg" ? new Blob(["jpg"]) : (null as never)
    )
    const l = loader({ originalBlob })
    const ahead = l.prefetch(raw)
    await waitUntil(() => expect(originalBlob).toHaveBeenCalledTimes(1))
    const opened = await l.open(raw)
    expect(opened).toMatchObject({ preview: true, linear: null })
    expect(await opened!.interim).toBeNull()
    release()
    await ahead
    expect(await opened!.complete).toBeNull()
    expect(originalBlob).toHaveBeenCalledTimes(1)
    readAsset.mockImplementation(async () => new Blob(["jpg"]))
    unstubAllGlobals()
  })

  it("swallows a failed read-ahead", async () => {
    const originalBlob = vi.fn(async () => Promise.reject(new Error("unreadable")))
    readAsset.mockImplementation(async () => null as never)
    await expect(loader({ originalBlob }).prefetch(raw)).resolves.toBeUndefined()
    expect(originalBlob).toHaveBeenCalledTimes(1)
    readAsset.mockImplementation(async () => new Blob(["jpg"]))
  })

  it("reports a source it cannot finish as null instead of rejecting", async () => {
    stubGlobal("createImageBitmap", async () => Promise.reject(new Error("no memory")))
    stubGlobal("ImageData", FakeImageData)
    const linear = { kind: "linear", width: 1, height: 1, data: new Uint16Array(4), color }
    const opened = await loader({ loadLinear: async () => linear }).open(raw)
    expect(await opened!.complete).toBeNull()
    unstubAllGlobals()
  })

  it("reports a failed decode behind the import preview as null", async () => {
    stubGlobal("createImageBitmap", async () => ({ width: 4, height: 2, close: vi.fn() }))
    readAsset.mockImplementation(async (...a: unknown[]) => {
      if (String(a[2]) === "r.jpg") return new Blob(["jpg"])
      throw new Error("disk gone")
    })
    const opened = await loader().open(raw)
    expect(opened).toMatchObject({ preview: true })
    expect(await opened!.complete).toBeNull()
    readAsset.mockImplementation(async () => new Blob(["jpg"]))
    unstubAllGlobals()
  })
})
