import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { decodeIntoCache } from "../../../services/source-decode.service"
import { SOURCE_TILE } from "../../../constants/export-profile.constants"
import type { SourceTileCache } from "../../../services/source-tile-cache.service"
import { fakeBitmap, installFakeCanvas } from "../../../../../test/export-fake-canvas"

const image = { decodeImageFile: vi.fn(), decodeEnhancedDng: vi.fn() }
const raw = { canDecodeRaw: vi.fn(), decodeRawStrips: vi.fn() }
const preview = { decodeEmbeddedPreview: vi.fn() }
const exif = { extractExif: vi.fn() }
const stream = { streamJpegIntoCache: vi.fn() }

await mockModule("@/core/codecs/decode/services/decode-image.service", () => image)
await mockModule("@/core/codecs/decode/services/raw-decoder.service", () => raw)
await mockModule("@/core/codecs/decode/helpers/embedded-preview.helpers", () => preview)
await mockModule("@/core/codecs/exif/helpers/extract-exif.helpers", () => exif)
await mockModule("@/core/export/services/jpeg-source.service", () => stream)

let photos = 0
const job = (sourceFormat: "raw" | "image" | "enhanced-dng", sourceName = "a.png", type = "") => ({
  jobId: "j",
  imageId: `i${++photos}`, // a RAW that failed is remembered by id
  source: new Blob(["x"], { type }),
  sourceName,
  sourceFormat
})
const decode = (j: ReturnType<typeof job>) => decodeIntoCache(j, 1 << 28)

/** A bitmap whose red channel is the row's strip number. */
function bitmap(width: number, height: number) {
  const b = fakeBitmap(width, height)
  for (let y = 0; y < height; y++) b.data.fill(1 + Math.floor(y / SOURCE_TILE), y * width * 4, (y + 1) * width * 4)
  return b
}

const pixel = async (cache: SourceTileCache, y: number) =>
  (await cache.readRegion({ x: 0, y, width: 1, height: 1 }))[0]

beforeEach(() => {
  installFakeCanvas()
  stubGlobal("navigator", {}) // no OPFS
  stubGlobal("indexedDB", undefined) // the cache lives in memory
  vi.resetAllMocks()
  exif.extractExif.mockResolvedValue({ orientation: 6 })
})
afterEach(() => unstubAllGlobals())

describe("decodeIntoCache: flags of the job", () => {
  it("goes straight to the embedded preview for a RAW that already failed", async () => {
    raw.canDecodeRaw.mockReturnValue(true)
    preview.decodeEmbeddedPreview.mockResolvedValue(bitmap(2, 2))
    const out = await decode({ ...job("raw", "a.dng"), skipRawDecode: true } as never)
    expect(out.fromEmbeddedPreview).toBe(true)
    expect(raw.decodeRawStrips).not.toHaveBeenCalled()
  })

  it("copies the photo through an opaque canvas, so transparency is black as in Develop", async () => {
    image.decodeImageFile.mockResolvedValue({ bitmap: bitmap(1, 1) })
    const context = vi.spyOn(OffscreenCanvas.prototype, "getContext")
    await decode(job("image"))
    expect((context.mock.calls[0] as unknown[])[1]).toMatchObject({ alpha: false })
    context.mockRestore()
  })
})

describe("decodeIntoCache: images", () => {
  it("copies the browser's bitmap strip by strip, then closes it", async () => {
    const b = bitmap(3, SOURCE_TILE + 2)
    image.decodeImageFile.mockResolvedValue({ bitmap: b })
    const out = await decode(job("image"))
    expect(image.decodeImageFile.mock.calls[0][1]).toBe("full")
    expect(out).toMatchObject({ kind: "rgba8", fromEmbeddedPreview: false })
    expect([out.cache.width, out.cache.height]).toEqual([3, SOURCE_TILE + 2])
    expect([await pixel(out.cache, SOURCE_TILE - 1), await pixel(out.cache, SOURCE_TILE)]).toEqual([1, 2])
    expect(b.close).toHaveBeenCalled()
  })

  it("closes the bitmap and drops the cache when copying fails", async () => {
    const b = bitmap(2, 2)
    image.decodeImageFile.mockResolvedValue({ bitmap: b })
    stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return {
            clearRect: () => undefined,
            drawImage: () => {
              throw new Error("draw")
            }
          }
        }
      }
    )
    await expect(decode(job("image"))).rejects.toThrow("draw")
    expect(b.close).toHaveBeenCalled()
  })

  it("decodes an enhanced DNG with its own decoder", async () => {
    image.decodeEnhancedDng.mockResolvedValue(bitmap(2, 2))
    const out = await decode(job("enhanced-dng", "a.dng"))
    expect(out.kind).toBe("rgba8")
    expect(await pixel(out.cache, 0)).toBe(1)
  })

  it.each([
    ["by type", "photo", "image/jpeg"],
    ["by name", "a.JPEG", ""]
  ])("streams a JPEG (%s) with its EXIF orientation", async (_how, name, type) => {
    const cache = {} as never
    stream.streamJpegIntoCache.mockResolvedValue(cache)
    const out = await decode(job("image", name, type))
    expect(out.cache).toBe(cache)
    expect(stream.streamJpegIntoCache.mock.calls[0][1]).toBe(6)
    expect(image.decodeImageFile).not.toHaveBeenCalled()
  })

  it("opens the streamed cache at the displayed size, upright when EXIF cannot be read", async () => {
    exif.extractExif.mockRejectedValue(new Error("bad"))
    stream.streamJpegIntoCache.mockImplementation((_b, _o, open) => open(5, 7))
    const out = await decode(job("image", "a.jpg"))
    expect(stream.streamJpegIntoCache.mock.calls[0][1]).toBe(1)
    expect([out.cache.width, out.cache.height, out.cache.bytesPerPixel]).toEqual([5, 7, 4])
  })

  it.each([
    ["refuses the file", async () => null],
    ["fails", async () => Promise.reject(new Error("wasm"))]
  ])("uses the browser when the JPEG streamer %s", async (_how, impl) => {
    stream.streamJpegIntoCache.mockImplementation(impl)
    image.decodeImageFile.mockResolvedValue({ bitmap: bitmap(2, 2) })
    expect((await decode(job("image", "a.jpg"))).cache.width).toBe(2)
  })
})

describe("decodeIntoCache: RAW", () => {
  const color = { wb: [1, 1, 1] }

  /** LibRaw handing over a 2-wide image as one strip of full-scale 16-bit RGB. */
  const decodes = () => {
    raw.canDecodeRaw.mockReturnValue(true)
    raw.decodeRawStrips.mockImplementation(async (_file, onInfo, onStrip) => {
      await onInfo({ width: 2, height: 2, colors: 3, color })
      await onStrip(0, 2, new Uint16Array(2 * 2 * 3).fill(65535))
    })
  }

  it("converts LibRaw's strips to half floats and keeps the camera colour", async () => {
    decodes()
    const out = await decode(job("raw", "a.CR2"))
    expect(out).toMatchObject({ kind: "linear", color, fromEmbeddedPreview: false })
    const px = new Uint16Array((await out.cache.readRegion({ x: 1, y: 1, width: 1, height: 1 })).slice().buffer)
    expect(Array.from(px)).toEqual([0x3c00, 0x3c00, 0x3c00, 0x3c00]) // 1.0, alpha 1
    expect(preview.decodeEmbeddedPreview).not.toHaveBeenCalled()
  })

  it.each([
    ["cannot run here", () => raw.canDecodeRaw.mockReturnValue(false)],
    [
      "crashes",
      () => {
        raw.canDecodeRaw.mockReturnValue(true)
        raw.decodeRawStrips.mockRejectedValue(new Error("out of memory"))
      }
    ]
  ])("falls back to the embedded preview, and says so, when LibRaw %s", async (_how, arrange) => {
    arrange()
    preview.decodeEmbeddedPreview.mockResolvedValue(bitmap(4, 3))
    const out = await decode(job("raw", "a.CR2"))
    expect(out).toMatchObject({ kind: "rgba8", fromEmbeddedPreview: true })
    expect(out.cache.width).toBe(4)
    expect(preview.decodeEmbeddedPreview.mock.calls[0][1]).toBe(6)
  })

  it("passes no orientation when the preview's EXIF cannot be read", async () => {
    raw.canDecodeRaw.mockReturnValue(false)
    exif.extractExif.mockRejectedValue(new Error("bad"))
    preview.decodeEmbeddedPreview.mockResolvedValue(bitmap(1, 1))
    await decode(job("raw", "a.CR2"))
    expect(preview.decodeEmbeddedPreview.mock.calls[0][1]).toBeUndefined()
  })

  it("does not fall back when storage is the problem", async () => {
    raw.canDecodeRaw.mockReturnValue(true)
    raw.decodeRawStrips.mockImplementation(async (_file, onInfo) => {
      await onInfo({ width: 2, height: 2, colors: 3, color })
      throw Object.assign(new Error("full"), { name: "ExportStorageError" })
    })
    await expect(decode(job("raw", "a.CR2"))).rejects.toHaveProperty("name", "ExportStorageError")
    expect(preview.decodeEmbeddedPreview).not.toHaveBeenCalled()
  })
})
