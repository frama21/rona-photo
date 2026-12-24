/** The edit source of a photo with more than 8 bits: from its cache, else from the original. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { waitUntil } from "@/test/wait"

const storage = {
  readAsset: vi.fn(async (..._a: unknown[]) => null as Blob | null),
  writeAsset: vi.fn(async (..._a: unknown[]) => undefined)
}
await mockModule("@/core/storage/services/storage.service", () => ({ storage }))
const decodeDisplayImage = vi.fn()
await mockModule("@/core/codecs/decode/services/display-image.service", () => ({
  decodeDisplayImage: (...a: unknown[]) => decodeDisplayImage(...a)
}))

import { encodeDisplayCache } from "../../../../color/helpers"
import type { DisplayImage } from "../../../../color/types"
import { displayImageOf } from "../../../services/display-registry.service"
import { readCachedDisplay, readDisplaySource } from "../../../services/display-source.service"
import { readStoredPreview } from "../../../services/edit-source-decode.service"
import type { EditSourceDeps } from "../../../types/edit-source.types"

const image: DisplayImage = { kind: "display", width: 1, height: 1, data: new Uint16Array([0, 0, 0, 0x3c00]) }
let n = 0
/** A photo not seen before: what a session learns about one is remembered by id. */
const photo = (over: object = {}) =>
  ({ id: `p${n++}`, isRaw: false, fileName: "a.tif", mimeType: "image/tiff", ...over }) as never
const deps = (over: Partial<EditSourceDeps> = {}) =>
  ({
    previewSize: () => 100,
    originalBlob: vi.fn(async () => new Blob(["tif"])),
    trimLinear: vi.fn(async () => undefined),
    ...over
  }) as unknown as EditSourceDeps

beforeEach(() => {
  vi.clearAllMocks()
  storage.readAsset.mockResolvedValue(null)
  stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: vi.fn() }))
  stubGlobal("ImageData", class {})
})
afterEach(() => unstubAllGlobals())

describe("readDisplaySource", () => {
  it.each([
    ["a JPEG", { fileName: "a.jpg" }],
    ["a RAW", { isRaw: true }],
    ["an enhanced photo", { enhanced: true }],
    ["an unsupported photo", { unsupported: true }]
  ])("leaves %s alone", async (_why, over) => {
    expect(await readDisplaySource(deps(), "p", photo(over))).toBeNull()
    expect(storage.readAsset).not.toHaveBeenCalled()
    expect(decodeDisplayImage).not.toHaveBeenCalled()
  })

  it("decodes the original at preview size, ties the image to the bitmap and caches it", async () => {
    const bitmap = { close: vi.fn() }
    decodeDisplayImage.mockResolvedValue({ bitmap, display: image })
    const d = deps()
    const record = photo()
    const source = await readStoredPreview(d, new Map(), "p", record)
    expect(source!.bitmap).toBe(bitmap as never)
    expect(displayImageOf(bitmap)).toBe(image)
    expect(decodeDisplayImage.mock.calls[0].slice(1, 4)).toEqual(["tiff", "full", 100])
    await waitUntil(() => expect(d.trimLinear).toHaveBeenCalled())
    expect(storage.writeAsset.mock.calls[0][2]).toBe(`${(record as { id: string }).id}-pv2.lin`)
  })

  it("reads the cache without decoding again", async () => {
    storage.readAsset.mockResolvedValue(await encodeDisplayCache(image))
    const d = deps()
    const source = await readDisplaySource(d, "p", photo())
    expect(displayImageOf(source!.bitmap)).toEqual(image)
    expect(d.originalBlob).not.toHaveBeenCalled()
    expect(d.trimLinear).toHaveBeenCalled()
  })

  it("remembers that a file holds 8 bits", async () => {
    const bitmap = { close: vi.fn() }
    decodeDisplayImage.mockResolvedValue({ bitmap })
    const record = photo()
    expect(await readDisplaySource(deps(), "p", record)).toBeNull()
    expect(await readDisplaySource(deps(), "p", record)).toBeNull()
    expect(bitmap.close).toHaveBeenCalledTimes(1)
    expect(decodeDisplayImage).toHaveBeenCalledTimes(1)
  })

  it("is null without the original, and a full cache does not fail the open", async () => {
    expect(await readDisplaySource(deps({ originalBlob: async () => null }), "p", photo())).toBeNull()
    decodeDisplayImage.mockResolvedValue({ bitmap: {}, display: image })
    storage.writeAsset.mockRejectedValueOnce(new Error("quota"))
    expect(await readDisplaySource(deps(), "p", photo())).not.toBeNull()
  })

  it("has no cached image for a file that cannot have one", async () => {
    expect(await readCachedDisplay("p", photo({ fileName: "a.png" }))).toBeNull()
  })
})
