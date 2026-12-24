/** The camera's JPEG read from a RAW's start. The bytes and the EXIF reader are real; only createImageBitmap is a fake. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { extractExif } from "@/core/codecs/exif/helpers"
import { PREVIEW_HEAD_BYTES } from "../../../decode/constants"
import { decodeHeadPreview } from "../../../decode/services/head-preview.service"

const decode = vi.fn()
const source = { width: 3000, height: 2000, close: vi.fn() }
const scaled = { width: 1920, height: 1280 }

beforeEach(() => {
  source.close.mockClear()
  decode.mockReset().mockImplementation(async (src: unknown) => (src instanceof Blob ? source : scaled))
  stubGlobal("createImageBitmap", decode)
})
afterEach(() => unstubAllGlobals())

/** The start of a little-endian TIFF-based RAW: one IFD, holding the orientation when given. */
function tiffHead(orientation?: number): number[] {
  const entry = orientation === undefined ? [] : [0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0]
  return [0x49, 0x49, 42, 0, 8, 0, 0, 0, entry.length / 12, 0, ...entry, 0, 0, 0, 0]
}

const segment = (marker: number, body: number[]) => [0xff, marker, 0, body.length + 2, ...body]

/** SOI, APP0 (or the given segment), a frame header of this size, SOS, a few scan bytes, EOI. */
function jpeg(width = 3000, height = 2000, sof = 0xc0, app = segment(0xe0, [0x4a, 0x46, 0x49, 0x46])): number[] {
  const size = [height >> 8, height & 255, width >> 8, width & 255]
  return [0xff, 0xd8, ...app, ...segment(sof, [8, ...size, 3]), ...segment(0xda, [1, 1, 0]), 1, 2, 3, 0xff, 0xd9]
}

const exifApp = segment(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiffHead(1)])
const raw = (parts: number[][], name = "a.cr2") => new File([new Uint8Array(parts.flat())], name)
const run = (file: File, size = { width: 3000, height: 2000 }, maxDim = 1920) =>
  decodeHeadPreview(file, size, maxDim)
/** The bytes of the picture handed to the browser. */
const handed = async () => [...new Uint8Array(await (decode.mock.calls[0][0] as Blob).arrayBuffer())]

describe("decodeHeadPreview", () => {
  it.each([1, 3, 8])("writes the RAW's orientation %i into a JPEG that has no EXIF", async orientation => {
    const picture = jpeg()
    const trailing = [9, 8, 7]
    await run(raw([tiffHead(orientation), picture, trailing]))
    const out = await handed()
    // SOI, APP1 of 34 bytes, "Exif", a big-endian TIFF with the one orientation entry.
    expect(out.slice(0, 38)).toEqual([
      ...[0xff, 0xd8, 0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0],
      ...[0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1],
      ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0],
      ...[0, 0, 0, 0]
    ])
    expect(out.slice(38)).toEqual([...picture.slice(2), ...trailing])
    expect((decode.mock.calls[0][0] as Blob).type).toBe("image/jpeg")
    // A real EXIF reader agrees with it.
    expect((await extractExif(new File([new Uint8Array(out)], "a.jpg"))).orientation).toBe(orientation)
  })

  it("passes on a JPEG with its own EXIF unchanged, to the end of the file", async () => {
    const picture = jpeg(3000, 2000, 0xc0, exifApp)
    // No orientation in the RAW: the JPEG's own tag is enough.
    await run(raw([tiffHead(), picture, [9, 8, 7]]))
    expect(await handed()).toEqual([...picture, 9, 8, 7])
    expect((decode.mock.calls[0][0] as Blob).type).toBe("image/jpeg")
  })

  it.each([undefined, 0, 9])("gives null for a RAW orientation of %s", async orientation => {
    expect(await run(raw([tiffHead(orientation), jpeg()]))).toBeNull()
    expect(decode).not.toHaveBeenCalled()
  })

  it.each(["a.nef", "a.dng", "a.gpr", "a.jpg", "cr2"])("gives null for %s without reading it", async name => {
    const file = raw([tiffHead(1), jpeg()], name)
    const slice = vi.spyOn(file, "slice")
    expect(await run(file)).toBeNull()
    expect(slice).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })

  it.each([
    ["no JPEG", [1, 2, 0xff, 3, 0xff, 0xd8, 0, 0xff]],
    ["only a JPEG too small", jpeg(1500, 1000)],
    ["a lossless stream", jpeg(3000, 2000, 0xc3)],
    ["a scan before any frame header", [0xff, 0xd8, ...segment(0xda, [1, 1, 0]), ...jpeg().slice(2)]],
    ["an end marker before any frame header", [0xff, 0xd8, 0xff, 0xd9, ...jpeg().slice(2)]],
    ["a header cut off", jpeg().slice(0, 12)],
    ["a segment running past the end", [0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 0, 0, 0, 0, 0, 0]],
    ["a segment of length zero", [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]]
  ])("gives null with %s", async (_name, bytes) => {
    expect(await run(raw([tiffHead(1), bytes]))).toBeNull()
    expect(decode).not.toHaveBeenCalled()
  })

  it.each([0xc1, 0xc2])("reads the size from frame header %i", async sof => {
    expect(await run(raw([tiffHead(1), jpeg(3000, 2000, sof)]))).not.toBeNull()
  })

  it.each([
    ["too small", jpeg(160, 120)],
    ["lossless", jpeg(6000, 4000, 0xc3)]
  ])("skips a JPEG that is %s and takes the next one", async (_name, first) => {
    const picture = jpeg(3000, 2000, 0xc0, exifApp)
    await run(raw([tiffHead(1), first, picture]))
    expect(await handed()).toEqual(picture)
  })

  it("only searches the start of the file for the JPEG", async () => {
    const pad = (n: number) => new Uint8Array(n)
    const at = (offset: number) =>
      new File([new Uint8Array(tiffHead(1)), pad(offset - tiffHead(1).length), new Uint8Array(jpeg())], "a.cr2")
    expect(await run(at(PREVIEW_HEAD_BYTES))).toBeNull()
    expect(decode).not.toHaveBeenCalled()
    expect(await run(at(PREVIEW_HEAD_BYTES - 100))).not.toBeNull()
  })

  it("reads an RW2, whatever the case of its extension", async () => {
    expect(await run(raw([tiffHead(1), jpeg()], "a.RW2"))).not.toBeNull()
  })

  it("gives null and frees the picture when scaling it fails", async () => {
    decode.mockImplementation(async (src: unknown) => {
      if (src instanceof Blob) return source
      throw new Error("out of memory")
    })
    expect(await run(raw([tiffHead(1), jpeg()]))).toBeNull()
    expect(source.close).toHaveBeenCalledTimes(1)
  })

  it("gives null when the browser rejects the JPEG", async () => {
    decode.mockRejectedValue(new Error("corrupt"))
    expect(await run(raw([tiffHead(1), jpeg()]))).toBeNull()
  })

  it("gives null and frees a picture of another shape", async () => {
    expect(await run(raw([tiffHead(1), jpeg()]), { width: 2000, height: 3000 })).toBeNull()
    expect(source.close).toHaveBeenCalledTimes(1)
  })

  it("scales the picture to the wanted long edge", async () => {
    expect<unknown>(await run(raw([tiffHead(1), jpeg()]))).toBe(scaled)
    expect(decode.mock.calls[1]).toEqual([
      source,
      { resizeWidth: 1920, resizeHeight: 1280, resizeQuality: "high" }
    ])
    expect(source.close).toHaveBeenCalledTimes(1)
  })

  it("accepts a sensor a few pixels larger than its JPEG", async () => {
    const full = { width: 5184, height: 3456, close: vi.fn() }
    decode.mockResolvedValue(full)
    const out = await run(raw([tiffHead(1), jpeg(5184, 3456)]), { width: 5202, height: 3464 }, 5184)
    expect<unknown>(out).toBe(full)
    expect(full.close).not.toHaveBeenCalled()
  })
})
