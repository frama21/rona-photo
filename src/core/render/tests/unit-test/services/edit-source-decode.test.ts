/** Getting a photo's editable pixels: from the stored previews, else by decoding the original and caching the result. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { waitUntil } from "@/test/wait"

const storage = {
  readAsset: vi.fn(async (..._a: unknown[]) => null as Blob | null),
  writeAsset: vi.fn(async (..._a: unknown[]) => undefined)
}
await mockModule("@/core/storage/services/storage.service", () => ({ storage }))
const decodeImageFile = vi.fn()
const decodeEnhancedDng = vi.fn()
await mockModule("@/core/codecs/decode/services/decode-image.service", () => ({
  decodeImageFile: (...a: unknown[]) => decodeImageFile(...a),
  decodeEnhancedDng: (...a: unknown[]) => decodeEnhancedDng(...a)
}))
await mockModule("@/core/codecs/decode/services/linear-worker-client.service", () => ({
  encodeLinearCacheOffThread: async () => new Blob(["lin"])
}))

import { displayImageOf } from "../../../services/display-registry.service"
import { markRawDecodeFailed } from "../../../../codecs/decode/services/raw-failures.service"
import { cachePreview, decodeAndCache, readStoredPreview } from "../../../services/edit-source-decode.service"
import type { EditSourceDeps } from "../../../types/edit-source.types"
import { FakeCanvas } from "../../../../../test/render-fake-canvas"

const bitmap = (width: number, height: number) =>
  new FakeCanvas(width, height) as unknown as ImageBitmap & FakeCanvas
const photo = (over: object = {}) =>
  ({ id: "a", isRaw: false, fileName: "a.jpg", mimeType: "image/jpeg", ...over }) as never
const linear = { kind: "linear", width: 1, height: 1 }
const COLOR = { camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1], asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }

const deps = (over: Partial<EditSourceDeps> = {}) =>
  ({
    previewSize: () => 100,
    record: () => undefined,
    originalBlob: async () => new Blob(["raw"]),
    loadLinear: async () => null,
    setEmbeddedPreview: vi.fn(),
    trimLinear: vi.fn(async () => undefined),
    thumbnails: () => null,
    ...over
  }) as EditSourceDeps

beforeEach(() => {
  vi.clearAllMocks()
  storage.readAsset.mockResolvedValue(null)
  stubGlobal("createImageBitmap", async (_from: unknown, opts?: { resizeWidth: number; resizeHeight: number }) =>
    bitmap(opts?.resizeWidth ?? 2, opts?.resizeHeight ?? 1)
  )
  stubGlobal(
    "OffscreenCanvas",
    class extends FakeCanvas {
      convertToBlob = async () => new Blob(["jpg"])
    }
  )
})
afterEach(() => unstubAllGlobals())

describe("decodeAndCache", () => {
  it("downscales a decoded bitmap to the preview size and closes the big one", async () => {
    const big = bitmap(400, 200)
    decodeImageFile.mockResolvedValue({ bitmap: big })
    const out = await decodeAndCache(deps(), "p", photo())
    expect([out!.bitmap.width, out!.bitmap.height]).toEqual([100, 50])
    expect(big.closed).toBe(1)
    expect(decodeImageFile.mock.calls[0].slice(1, 3)).toEqual(["full", 100])
    expect(storage.writeAsset).not.toHaveBeenCalled() // only RAWs are cached
  })

  it("decodes an enhanced DNG as a TIFF, keeping one already small enough", async () => {
    const small = bitmap(80, 40)
    decodeEnhancedDng.mockResolvedValue(small)
    expect(await decodeAndCache(deps(), "p", photo({ enhanced: true }))).toEqual({ bitmap: small })
    expect(decodeImageFile).not.toHaveBeenCalled()
  })

  it("keeps a RAW's linear source and caches both previews in the background", async () => {
    const decoded = { bitmap: bitmap(100, 50), linear }
    decodeImageFile.mockResolvedValue(decoded)
    const d = deps()
    expect<unknown>(await decodeAndCache(d, "p", photo({ isRaw: true }))).toEqual(decoded)
    await waitUntil(() => expect(storage.writeAsset).toHaveBeenCalledTimes(2))
    expect(storage.writeAsset.mock.calls.map(c => c[2])).toEqual(["a-pv2.lin", expect.stringMatching(/\.jpg$/)])
    expect(d.trimLinear).toHaveBeenCalledWith("p", "a")
  })

  it.each([
    ["an unsupported photo", photo({ unsupported: true }), {}],
    ["a missing original", photo(), { originalBlob: async () => null }]
  ])("is null for %s, without decoding", async (_why, image, over) => {
    expect(await decodeAndCache(deps(over), "p", image)).toBeNull()
    expect(decodeImageFile).not.toHaveBeenCalled()
  })

  it("is null when the decoder fails", async () => {
    decodeImageFile.mockRejectedValue(new Error("corrupt"))
    expect(await decodeAndCache(deps(), "p", photo())).toBeNull()
  })
})

describe("a decoded high-precision photo", () => {
  it("keeps the bitmap at its size, tied to its display image", async () => {
    const big = bitmap(400, 200)
    const display = { kind: "display", width: 400, height: 200 }
    decodeImageFile.mockResolvedValue({ bitmap: big, display })
    const out = await decodeAndCache(deps(), "p", photo())
    expect(out!.bitmap).toBe(big)
    expect(displayImageOf(big)).toBe(display as never)
  })
})

describe("the embedded-preview flag", () => {
  it.each([
    [true, true],
    [undefined, false]
  ])("records for a RAW whether its original fell back (%s)", async (fromEmbeddedPreview, recorded) => {
    decodeImageFile.mockResolvedValue({ bitmap: bitmap(80, 40), fromEmbeddedPreview })
    const d = deps()
    await decodeAndCache(d, "p", photo({ isRaw: true }))
    expect(d.setEmbeddedPreview).toHaveBeenCalledWith("a", recorded)
  })

  it("is not recorded for other photos", async () => {
    decodeImageFile.mockResolvedValue({ bitmap: bitmap(80, 40) })
    const d = deps()
    await decodeAndCache(d, "p", photo())
    expect(d.setEmbeddedPreview).not.toHaveBeenCalled()
  })
})

describe("cachePreview", () => {
  it("tells the thumbnails, about the latest record, unless asked not to", async () => {
    const latest = { id: "a", latest: true }
    const invalidate = vi.fn()
    const d = deps({ record: () => latest as never, thumbnails: () => ({ invalidate }) as never })
    await cachePreview(d, "p", photo(), { bitmap: bitmap(4, 2) }, false)
    expect(invalidate).not.toHaveBeenCalled()
    await cachePreview(d, "p", photo(), { bitmap: bitmap(4, 2) })
    expect(invalidate).toHaveBeenCalledWith(latest)
  })

  it("never fails the caller when the disk write fails", async () => {
    storage.writeAsset.mockRejectedValueOnce(new Error("quota"))
    await expect(cachePreview(deps(), "p", photo(), { bitmap: bitmap(4, 2) })).resolves.toBeUndefined()
  })
})

describe("readStoredPreview", () => {
  it("passes over a preview left by an earlier session's fallback, so the RAW is decoded again", async () => {
    storage.readAsset.mockResolvedValue(new Blob(["jpg"]))
    const record = photo({ id: "old", isRaw: true, fromEmbeddedPreview: true })
    expect(await readStoredPreview(deps(), new Map(), "p", record)).toBeNull()
    // Without the original there is nothing to retry with.
    const offline = deps({ originalBlob: async () => null })
    expect(await readStoredPreview(offline, new Map(), "p", record)).not.toBeNull()
    markRawDecodeFailed("old")
    expect(await readStoredPreview(deps(), new Map(), "p", record)).not.toBeNull()
  })

  it("tells the decoder which photo it is, and that a TIFF keeps the look it was imported with", async () => {
    decodeImageFile.mockResolvedValue({ bitmap: bitmap(8, 4) })
    await decodeAndCache(deps(), "p", photo({ id: "r", isRaw: true }))
    expect(decodeImageFile.mock.calls[0][3]).toMatchObject({ photoId: "r", asStored: true })
    await decodeAndCache(deps(), "p", photo({ tiffManaged: true }))
    expect(decodeImageFile.mock.calls[1][3]).toMatchObject({ photoId: undefined, asStored: false })
  })

  it("uses a RAW's cached linear source with its display rendering", async () => {
    stubGlobal(
      "ImageData",
      class {
        constructor(public data: Uint8ClampedArray) {}
      }
    )
    const cached = { kind: "linear", width: 1, height: 1, data: new Uint16Array(4), color: COLOR }
    const d = deps({ loadLinear: async () => cached as never })
    const source = await readStoredPreview(d, new Map(), "p", photo({ isRaw: true }))
    expect(source!.linear).toBe(cached as never)
  })

  it("is null without a stored preview, or with one that does not decode", async () => {
    expect(await readStoredPreview(deps(), new Map(), "p", photo())).toBeNull()
    storage.readAsset.mockResolvedValue(new Blob(["x"]))
    stubGlobal("createImageBitmap", async () => Promise.reject(new Error("bad")))
    expect(await readStoredPreview(deps(), new Map(), "p", photo())).toBeNull()
  })
})
