/** One file into one photo: what the record holds and what is written, with the decoders faked. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { importPhoto, rebuildThumbnails } from "../../../services/import-photo.service"
import { UnsupportedFormatError } from "@/core/codecs/decode/services"
import { makeImageRecord } from "../../../../../test/factories"

const decode = vi.fn()
const bitmap = { close: vi.fn() }
const headPreview = vi.fn()
/** Called by every write, so a test can hold it back or fail it. */
const write = vi.fn(async () => undefined)
const written = [] as Array<[string, string, string, string | undefined]>
await mockModule("@/core/codecs/decode/services", () => ({
  decodeHeadPreview: headPreview,
  decodeImageFile: decode,
  isRawFile: (name: string) => /\.cr[23]$/.test(name),
  UnsupportedFormatError: class extends Error {
    constructor(
      message: string,
      readonly reason: string
    ) {
      super(message)
    }
  }
}))
await mockModule("@/core/codecs/decode/helpers", async original => ({
  ...original,
  computePHash: () => "f".repeat(16),
  generateThumbnails: async (_bitmap: unknown, sizes: Array<{ name: string }>) =>
    sizes.map(s => ({ name: s.name, blob: new Blob([s.name]) }))
}))
await mockModule("@/core/codecs/exif/helpers", () => ({
  extractExif: async () => ({ cameraMake: "Exif", iso: 100, dateTime: "2020-01-01T00:00:00.000Z" })
}))
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    writeAsset: async (projectId: string, kind: string, name: string, _blob: Blob, size?: string) => {
      written.push([projectId, kind, name, size])
      await write()
    }
  }
}))

const sizes = [
  { name: "sm", maxDimension: 200 },
  { name: "preview", maxDimension: 1920 }
]
const rules = { maxRonaBytes: 1000, maxXmpBytes: 1000, isShallow: () => true, newId: () => "id1" }
const scanned = (name: string, extra: object = {}) => ({
  file: new File(["x"], name, { lastModified: 0 }),
  relativePath: `day/${name}`,
  ...extra
})
const opts = { projectId: "p1", copyOriginal: true, previewResolution: 1920, sizes, rules }

beforeEach(() => {
  written.length = 0
  bitmap.close.mockClear()
  write.mockReset().mockResolvedValue(undefined)
  decode.mockReset().mockResolvedValue({ bitmap, width: 40, height: 30 })
  headPreview.mockReset().mockResolvedValue(null)
})

describe("importPhoto", () => {
  it("records that a RAW is shown from its embedded preview, and nothing otherwise", async () => {
    expect(await importPhoto(scanned("a.cr3"), opts)).not.toHaveProperty("fromEmbeddedPreview")
    decode.mockResolvedValue({ bitmap, width: 40, height: 30, fromEmbeddedPreview: true })
    expect((await importPhoto(scanned("a.cr3"), opts)).fromEmbeddedPreview).toBe(true)
  })

  it("writes thumbnails, preview and the original copy, and frees the bitmap", async () => {
    const record = await importPhoto(scanned("a.jpg"), opts)
    expect(record).toMatchObject({
      id: "id1",
      relativePath: "day/a.jpg",
      dimensions: { width: 40, height: 30 },
      phash: "f".repeat(16),
      captureDate: "2020-01-01T00:00:00.000Z",
      isRaw: false,
      unsupported: false
    })
    expect(written).toEqual([
      ["p1", "thumbnails", "id1.jpg", "sm"],
      ["p1", "previews", "id1.jpg", "preview"],
      ["p1", "originals", "day/a.jpg", undefined]
    ])
    expect(bitmap.close).toHaveBeenCalledTimes(1)
  })

  it("prefers the RAW decoder's metadata, sensor size and as-shot white over the file's", async () => {
    decode.mockResolvedValue({
      bitmap,
      width: 40,
      height: 30,
      fullWidth: 4000,
      fullHeight: 3000,
      exif: { cameraMake: "LibRaw", dateTime: "2021-02-03T00:00:00.000Z" },
      rawColor: { asShotKelvin: 4800, asShotTint: 7 }
    })
    const record = await importPhoto(scanned("a.cr3"), { ...opts, copyOriginal: false })
    expect(record).toMatchObject({
      isRaw: true,
      processVersion: 2,
      dimensions: { width: 4000, height: 3000 },
      exif: { cameraMake: "LibRaw", iso: 100 },
      captureDate: "2021-02-03T00:00:00.000Z",
      asShot: { kelvin: 4800, tint: 7 }
    })
    expect(written.map(w => w[1])).toEqual(["thumbnails", "previews"])
  })

  it("lists an unsupported file with its reason, writing nothing for it, but still reads its sidecar", async () => {
    decode.mockRejectedValue(new UnsupportedFormatError("no decoder", "raw"))
    const rona = new File([JSON.stringify({ app: "RONA", rating: 4 })], "a.rona.json")
    const record = await importPhoto(scanned("a.cr3", { sidecar: { rona } }), opts)
    expect(record).toMatchObject({
      unsupported: true,
      decodeError: "no decoder",
      decodeErrorKind: "raw",
      rating: 4
    })
    expect(written).toEqual([])
  })

  it("fails for any other decode error", async () => {
    decode.mockRejectedValue(new Error("out of memory"))
    await expect(importPhoto(scanned("a.jpg"), opts)).rejects.toThrow("out of memory")
    expect(written).toEqual([])
  })
})

describe("a TIFF", () => {
  it("is recorded as imported with its orientation and profile applied", async () => {
    decode.mockResolvedValue({ bitmap, width: 40, height: 30 })
    expect((await importPhoto(scanned("a.tif"), opts)).tiffManaged).toBe(true)
    expect(await importPhoto(scanned("a.jpg"), opts)).not.toHaveProperty("tiffManaged")
  })
})

describe("rebuildThumbnails", () => {
  const rawImage = { ...makeImageRecord("a"), fileName: "a.cr2", dimensions: { width: 6000, height: 4000 } }

  it("makes a RAW's sizes from the camera's JPEG, without the RAW decoder", async () => {
    const head = { close: vi.fn() }
    headPreview.mockResolvedValue(head)
    await rebuildThumbnails("p1", rawImage, new Blob(["x"]), 1920, sizes)
    expect(headPreview.mock.calls).toEqual([[expect.any(File), { width: 6000, height: 4000 }, 1920]])
    expect((headPreview.mock.calls[0][0] as File).name).toBe("a.cr2")
    expect(decode).not.toHaveBeenCalled()
    expect(written.map(w => w[1])).toEqual(["thumbnails", "previews"])
    expect(head.close).toHaveBeenCalledTimes(1)
  })

  it("decodes a RAW whose camera JPEG cannot be used", async () => {
    await rebuildThumbnails("p1", rawImage, new Blob(["x"]), 1920, sizes)
    expect(headPreview).toHaveBeenCalledTimes(1)
    expect(decode).toHaveBeenCalledTimes(1)
    expect(bitmap.close).toHaveBeenCalledTimes(1)
  })

  it("decodes the original under the record's name and writes every size again", async () => {
    const image = { ...makeImageRecord("a"), fileName: "a.jpg", mimeType: "image/jpeg" }
    await rebuildThumbnails("p1", image, new Blob(["x"]), 1920, sizes)
    expect(headPreview).not.toHaveBeenCalled()
    const [file] = decode.mock.calls[0] as [File]
    expect([file.name, file.type]).toEqual(["a.jpg", "image/jpeg"])
    expect(written).toEqual([
      ["p1", "thumbnails", "a.jpg", "sm"],
      ["p1", "previews", "a.jpg", "preview"]
    ])
    expect(bitmap.close).toHaveBeenCalledTimes(1)
  })

  it("writes the sizes side by side", async () => {
    let startedBeforeFirstEnd = 0
    write.mockImplementationOnce(async () => {
      await new Promise(resolve => setTimeout(resolve, 5))
      startedBeforeFirstEnd = written.length
    })
    const image = { ...makeImageRecord("a"), fileName: "a.jpg", mimeType: "image/jpeg" }
    await rebuildThumbnails("p1", image, new Blob(["x"]), 1920, sizes)
    expect(startedBeforeFirstEnd).toBe(sizes.length)
  })

  it("fails when one size cannot be written", async () => {
    write.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("no space left"))
    const image = { ...makeImageRecord("a"), fileName: "a.jpg", mimeType: "image/jpeg" }
    await expect(rebuildThumbnails("p1", image, new Blob(["x"]), 1920, sizes)).rejects.toThrow("no space left")
  })
})
