/** Which decoder a file goes to, and what each failure falls back to. UTIF is real; browser decoders are fakes. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import {
  decodeEnhancedDng,
  decodeImageFile,
  decodeRawInterim,
  isRawFile,
  UnsupportedFormatError
} from "../../../decode/services/decode-image.service"
import { rawDecodeFailed } from "../../../decode/services/raw-failures.service"
import { buildDng } from "../helpers/dng-builder"

const raw = { decodeRawForImport: vi.fn(), decodeRawFull: vi.fn(), decodeRawHalfLinear: vi.fn() }
const preview = { decodeEmbeddedPreview: vi.fn() }
const exif = { extractExif: vi.fn() }
const heic = { decodeHeic: vi.fn() }
await mockModule("@/core/codecs/decode/services/raw-decoder.service", () => raw)
await mockModule("@/core/codecs/decode/helpers/embedded-preview.helpers", () => preview)
await mockModule("@/core/codecs/exif/helpers/extract-exif.helpers", () => exif)
await mockModule("@/core/codecs/decode/services/heic-decoder.service", () => heic)

class FakeImageData {
  constructor(
    public data: Uint8ClampedArray,
    public width: number,
    public height: number
  ) {}
}
const native = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  stubGlobal("ImageData", FakeImageData)
  stubGlobal("createImageBitmap", native)
  native.mockImplementation(async (src: { width?: number; height?: number }) => ({
    width: src.width ?? 7,
    height: src.height ?? 5
  }))
})
afterEach(() => vi.restoreAllMocks())

interface Page {
  width?: number
  height?: number
  /** RGB bytes of the strip. */
  pixels?: number[]
}

/** A little-endian uncompressed 8-bit RGB TIFF with one strip per page. */
function tiff(pages: Page[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(4096)
  const dv = new DataView(out.buffer)
  out.set([0x49, 0x49, 42, 0])
  let at = 8
  let link = 4
  for (const p of pages) {
    const pixels = p.pixels ?? [0, 0, 0]
    const strip = at
    out.set(pixels, strip)
    at += pixels.length + (pixels.length % 2)
    const bits = at
    for (let c = 0; c < 3; c++) dv.setUint16(bits + c * 2, 8, true)
    at += 6
    const tags: [tag: number, type: number, count: number, value: number][] = [
      ...(p.width === undefined ? [] : [[256, 4, 1, p.width] as [number, number, number, number]]),
      ...(p.height === undefined ? [] : [[257, 4, 1, p.height] as [number, number, number, number]]),
      [258, 3, 3, bits],
      [259, 3, 1, 1],
      [262, 3, 1, 2],
      [273, 4, 1, strip],
      [277, 3, 1, 3],
      [278, 4, 1, p.height ?? 1],
      [279, 4, 1, pixels.length]
    ]
    dv.setUint32(link, at, true)
    dv.setUint16(at, tags.length, true)
    at += 2
    for (const [tag, type, count, value] of tags) {
      dv.setUint16(at, tag, true)
      dv.setUint16(at + 2, type, true)
      dv.setUint32(at + 4, count, true)
      dv.setUint32(at + 8, value, true)
      at += 12
    }
    link = at
    at += 4
  }
  return out.slice(0, at)
}

const file = (name: string, bytes: Uint8Array<ArrayBuffer> = new Uint8Array(8)) => new File([bytes], name)
const bitmap = (width: number, height: number) => ({ width, height }) as ImageBitmap

describe("a RAW LibRaw cannot decode", () => {
  const cut = () => new File([new Uint8Array(8)], "cut.dng")

  it("is tried once per photo and session, then served from its embedded preview", async () => {
    raw.decodeRawFull.mockRejectedValue(new Error("truncated"))
    preview.decodeEmbeddedPreview.mockResolvedValue({ width: 4, height: 3 })
    exif.extractExif.mockResolvedValue({})
    vi.spyOn(console, "warn").mockImplementation(() => {})
    for (let i = 0; i < 3; i++) {
      const out = await decodeImageFile(cut(), "full", 100, { photoId: "cut" })
      expect(out.fromEmbeddedPreview).toBe(true)
    }
    expect(raw.decodeRawFull).toHaveBeenCalledTimes(1)
    await expect(decodeRawInterim(cut(), 100, { photoId: "cut" })).rejects.toThrow("already failed")
    expect(rawDecodeFailed("cut")).toBe(true)
    await decodeImageFile(cut(), "full", 100, { photoId: "another" })
    expect(raw.decodeRawFull).toHaveBeenCalledTimes(2)
  })

  it("is remembered from a failed half-size decode, but not from a superseded one", async () => {
    raw.decodeRawHalfLinear.mockRejectedValueOnce(new DOMException("gone", "AbortError"))
    await expect(decodeRawInterim(cut(), 100, { photoId: "half" })).rejects.toThrow("gone")
    expect(rawDecodeFailed("half")).toBe(false)
    raw.decodeRawHalfLinear.mockRejectedValueOnce(new Error("oom"))
    await expect(decodeRawInterim(cut(), 100, { photoId: "half" })).rejects.toThrow("oom")
    expect(rawDecodeFailed("half")).toBe(true)
  })
})

describe("decodeRawInterim", () => {
  const dng = (photometric: number) =>
    new File([buildDng({ width: 2, height: 1, blocks: [new Uint8Array(4)], photometric })], "a.DNG")

  it("has nothing faster to offer for a linear DNG: there is no demosaic to save", async () => {
    raw.decodeRawHalfLinear.mockResolvedValue({ linear: { kind: "linear" } })
    expect(await decodeRawInterim(dng(34892), 100, { photoId: "linear" })).toBeNull()
    // Nor for a Foveon file, which has all colours at every pixel too.
    expect(await decodeRawInterim(new File([new Uint8Array(8)], "a.X3F"), 100)).toBeNull()
    expect(raw.decodeRawHalfLinear).not.toHaveBeenCalled()
    expect(rawDecodeFailed("linear")).toBe(false)
    expect(await decodeRawInterim(dng(32803), 100, { photoId: "cfa" })).toEqual({
      linear: { kind: "linear" }
    } as never)
  })
})

describe("isRawFile", () => {
  it("goes by the extension, whatever its case", () => {
    expect(isRawFile("IMG_1.CR3")).toBe(true)
    expect(isRawFile("a.b.nef")).toBe(true)
    expect(isRawFile("photo.jpg")).toBe(false)
    expect(isRawFile("cr2")).toBe(false)
  })
})

describe("TIFF files", () => {
  const big = { width: 2, height: 2, pixels: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120] }

  it("decodes only the largest page, as opaque RGBA", async () => {
    const thumb = { width: 1, height: 1, pixels: [1, 2, 3] }
    const out = await decodeImageFile(file("a.tif", tiff([thumb, big])))
    const given = native.mock.calls[0][0] as FakeImageData
    expect([given.width, given.height]).toEqual([2, 2])
    expect([...given.data]).toEqual([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255])
    expect([out.width, out.height]).toEqual([2, 2])
  })

  it.each([
    ["a page without dimensions", tiff([{}])],
    ["a page over the pixel budget", tiff([{ width: 30_000, height: 30_000 }])],
    ["no page at all", new Uint8Array([0x49, 0x49, 42, 0, 0, 0, 0, 0])],
    ["a broken chain", new Uint8Array([0x49, 0x49, 42, 0, 99, 0, 0, 0])]
  ])("hands %s to the native decoder instead", async (_name, bytes) => {
    const f = file("a.tiff", bytes)
    await decodeImageFile(f)
    expect(native.mock.calls).toEqual([[f]])
  })

  it("reads an enhanced DNG as TIFF, never through LibRaw", async () => {
    const out = await decodeEnhancedDng(new Blob([tiff([big])]))
    expect([out.width, out.height]).toEqual([2, 2])
    expect(native.mock.calls[0][0]).toBeInstanceOf(FakeImageData)
    expect(raw.decodeRawFull).not.toHaveBeenCalled()
  })
})

describe("other images", () => {
  it("returns the native bitmap and its size", async () => {
    native.mockResolvedValueOnce(bitmap(30, 20))
    const out = await decodeImageFile(file("a.jpg"))
    expect(out).toEqual({ bitmap: bitmap(30, 20), width: 30, height: 20 })
  })

  it("reports a format the browser cannot decode as undecodable", async () => {
    native.mockRejectedValue(new Error("nope"))
    const err = await decodeImageFile(file("a.bmp")).catch(e => e)
    expect(err).toBeInstanceOf(UnsupportedFormatError)
    expect(err).toMatchObject({ reason: "undecodable", name: "UnsupportedFormatError" })
    expect(err.message).toContain('"a.bmp" (.bmp)')
    expect(heic.decodeHeic).not.toHaveBeenCalled()
  })

  it.each(["a.heic", "a.HEIF"])("decodes %s with libheif when the browser cannot", async name => {
    native.mockRejectedValue(new Error("nope"))
    heic.decodeHeic.mockResolvedValue(bitmap(40, 30))
    expect(await decodeImageFile(file(name))).toEqual({ bitmap: bitmap(40, 30), width: 40, height: 30 })
  })

  it("says why when libheif fails too", async () => {
    native.mockRejectedValue(new Error("nope"))
    heic.decodeHeic.mockRejectedValue(new Error("corrupt box"))
    const err = await decodeImageFile(file("a.heic")).catch(e => e)
    expect(err).toMatchObject({ reason: "undecodable", message: 'HEIC decode failed for "a.heic": corrupt box' })
  })
})

describe("RAW files", () => {
  const exifData = { camera: "X" }

  it("imports through the fast path and takes the bitmap size as sensor size when unknown", async () => {
    raw.decodeRawForImport.mockResolvedValue({
      bitmap: bitmap(100, 60),
      fullWidth: 0,
      fullHeight: 0,
      exif: exifData
    })
    const f = file("a.cr2")
    const out = await decodeImageFile(f, "import", 512)
    expect(raw.decodeRawForImport).toHaveBeenCalledWith(f, 512)
    expect(raw.decodeRawFull).not.toHaveBeenCalled()
    expect(out).toMatchObject({ width: 100, height: 60, fullWidth: 100, fullHeight: 60, exif: exifData })
  })

  it("demosaics fully by default and keeps the sensor size and linear image", async () => {
    const linear = { kind: "linear" }
    raw.decodeRawFull.mockResolvedValue({
      bitmap: bitmap(100, 60),
      fullWidth: 6000,
      fullHeight: 4000,
      linear,
      rawColor: "c"
    })
    const f = file("a.nef")
    const opts = { priority: { level: 1 } }
    const out = await decodeImageFile(f, "full", undefined, opts)
    expect(raw.decodeRawFull).toHaveBeenCalledWith(f, undefined, opts)
    expect(out).toMatchObject({ fullWidth: 6000, fullHeight: 4000, linear, rawColor: "c" })
  })

  it("falls back to the embedded preview, turned by the file's orientation, when LibRaw fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    raw.decodeRawFull.mockRejectedValue(new Error("worker died"))
    exif.extractExif.mockResolvedValue({ orientation: 6 })
    preview.decodeEmbeddedPreview.mockResolvedValue(bitmap(80, 120))
    const out = await decodeImageFile(file("a.arw"))
    expect(preview.decodeEmbeddedPreview.mock.calls[0][1]).toBe(6)
    expect((preview.decodeEmbeddedPreview.mock.calls[0][0] as ArrayBuffer).byteLength).toBe(8)
    expect(out).toEqual({ bitmap: bitmap(80, 120), width: 80, height: 120, fromEmbeddedPreview: true })
    expect(warn.mock.calls[0][0]).toContain("worker died")
  })

  it("previews without an orientation when the EXIF cannot be read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    raw.decodeRawFull.mockRejectedValue(new Error("x"))
    exif.extractExif.mockRejectedValue(new Error("no exif"))
    preview.decodeEmbeddedPreview.mockResolvedValue(bitmap(4, 4))
    await decodeImageFile(file("a.dng"))
    expect(preview.decodeEmbeddedPreview.mock.calls[0][1]).toBeUndefined()
  })

  it("reports the LibRaw error when there is no preview either", async () => {
    raw.decodeRawFull.mockRejectedValue(new Error("bad magic"))
    exif.extractExif.mockResolvedValue({})
    preview.decodeEmbeddedPreview.mockRejectedValue(new Error("no jpeg"))
    const err = await decodeImageFile(file("a.raf")).catch(e => e)
    expect(err).toBeInstanceOf(UnsupportedFormatError)
    expect(err).toMatchObject({ reason: "raw", message: 'RAW decode failed for "a.raf": bad magic' })
  })

  it.each([
    ["an AbortError", new DOMException("superseded", "AbortError"), {}],
    ["any error after its signal aborted", new Error("late"), { signal: AbortSignal.abort() }]
  ])("passes %s on without trying the preview", async (_name, error, opts) => {
    raw.decodeRawFull.mockRejectedValue(error)
    await expect(decodeImageFile(file("a.cr3"), "full", undefined, opts)).rejects.toBe(error)
    expect(preview.decodeEmbeddedPreview).not.toHaveBeenCalled()
  })
})
