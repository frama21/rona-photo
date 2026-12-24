import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { decodeEmbeddedPreview, findEmbeddedJpegs } from "../../../decode/helpers/embedded-preview.helpers"

/** A structurally valid JPEG: SOI, APP0, SOF(n), SOS, `scan` entropy bytes, EOI. */
function jpeg(scan: number, sof = 0xc0): number[] {
  const seg = (m: number, body: number[]) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body]
  const entropy: number[] = []
  for (let i = 0; i < scan; i++) {
    // Include byte stuffing (FF 00) and a restart marker (FF D0): neither ends the scan.
    if (i % 997 === 0) entropy.push(0xff, 0x00)
    else if (i % 1499 === 0) entropy.push(0xff, 0xd0)
    else entropy.push((i * 31) & 0x7f)
  }
  return [
    0xff,
    0xd8,
    ...seg(0xe0, [0x4a, 0x46]),
    ...seg(sof, [8, 0, 16, 0, 16, 3]),
    ...seg(0xda, [1, 1, 0]),
    ...entropy,
    0xff,
    0xd9
  ]
}

describe("findEmbeddedJpegs (RAW fallback when LibRaw cannot run)", () => {
  it("finds previews inside arbitrary RAW bytes, largest first, and skips lossless raw data and thumbnails", () => {
    const junk = (n: number) => Array.from({ length: n }, (_, i) => (i * 7) & 0xff)
    const small = jpeg(40_000)
    const big = jpeg(90_000)
    const lossless = jpeg(120_000, 0xc3) // CR2-style sensor data: not a preview
    const thumb = jpeg(2_000) // below the size floor
    const parts = [junk(500), small, junk(300), lossless, junk(100), big, junk(50), thumb, junk(10)]
    const bytes = new Uint8Array(parts.flat())

    const found = findEmbeddedJpegs(bytes)
    expect(found).toHaveLength(2)
    expect(found[0].end - found[0].start).toBe(big.length)
    expect(found[1].end - found[1].start).toBe(small.length)
    for (const r of found) {
      expect([bytes[r.start], bytes[r.start + 1]]).toEqual([0xff, 0xd8])
      expect([bytes[r.end - 2], bytes[r.end - 1]]).toEqual([0xff, 0xd9])
    }
  })

  it("steps over stand-alone markers between segments", () => {
    const [soi0, soi1, ...rest] = jpeg(30_000)
    const bytes = new Uint8Array([soi0, soi1, 0xff, 0x01, 0xff, 0xd0, ...rest])
    expect(findEmbeddedJpegs(bytes)).toEqual([{ start: 0, end: bytes.length }])
  })

  it("rejects a truncated stream instead of reading past the end", () => {
    const cut = jpeg(30_000).slice(0, 20_000)
    expect(findEmbeddedJpegs(new Uint8Array(cut))).toEqual([])
  })
})

describe("decodeEmbeddedPreview", () => {
  const W = 60
  const H = 40
  const stored = { width: W, height: H, close: vi.fn() }
  const upright = { upright: true }
  let transform: number[] = []
  let canvasSize: number[] = []
  let hasContext = true
  const decode = vi.fn()

  beforeEach(() => {
    hasContext = true
    transform = []
    stored.close.mockClear()
    decode.mockReset().mockImplementation(async (src: unknown) => (src instanceof Blob ? stored : upright))
    stubGlobal("createImageBitmap", decode)
    stubGlobal(
      "OffscreenCanvas",
      class {
        constructor(width: number, height: number) {
          canvasSize = [width, height]
        }
        getContext() {
          if (!hasContext) return null
          return { setTransform: (...t: number[]) => (transform = t), drawImage: () => undefined }
        }
      }
    )
  })
  afterEach(() => unstubAllGlobals())

  const raw = (...jpegs: number[][]) => new Uint8Array(jpegs.flat()).buffer
  /** Where the current transform puts a source point. */
  const at = (x: number, y: number) => {
    const [a, b, c, d, e, f] = transform
    return [a * x + c * y + e, b * x + d * y + f]
  }

  it.each([undefined, 1, 9])("returns the preview as stored for orientation %s", async o => {
    expect(await decodeEmbeddedPreview(raw(jpeg(30_000)), o)).toBe(stored)
    expect(decode.mock.calls).toEqual([[expect.any(Blob), { imageOrientation: "none" }]])
  })

  // [orientation, where the stored top-left lands, where the stored top-right lands]
  it.each([
    [2, [W, 0], [0, 0]],
    [3, [W, H], [0, H]],
    [4, [0, H], [W, H]],
    [5, [0, 0], [0, W]],
    [6, [H, 0], [H, W]],
    [7, [H, W], [H, 0]],
    [8, [0, W], [0, 0]]
  ])("turns orientation %i upright", async (o, topLeft, topRight) => {
    expect<unknown>(await decodeEmbeddedPreview(raw(jpeg(30_000)), o)).toBe(upright)
    expect(canvasSize).toEqual(o >= 5 ? [H, W] : [W, H])
    expect(at(0, 0)).toEqual(topLeft)
    expect(at(W, 0)).toEqual(topRight)
    expect(stored.close).toHaveBeenCalledTimes(1)
  })

  /** A JPEG carrying its own EXIF orientation, as some cameras write their previews. */
  const tagged = (orientation: number, le = true) => {
    const n = (v: number, size: 2 | 4) => {
      const out = Array.from({ length: size }, (_, i) => (v >>> (i * 8)) & 255)
      return le ? out : out.reverse()
    }
    const tiff = [...(le ? [0x49, 0x49] : [0x4d, 0x4d]), ...n(42, 2), ...n(8, 4), ...n(1, 2)]
    const entry = [...n(0x112, 2), ...n(3, 2), ...n(1, 4), ...n(orientation, 2), 0, 0]
    const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, ...entry, 0, 0, 0, 0]
    const [soi0, soi1, ...rest] = jpeg(30_000)
    return [soi0, soi1, 0xff, 0xe1, 0, body.length + 2, ...body, ...rest]
  }
  /** The orientation left in the bytes handed to the browser. */
  const handed = async () => {
    const bytes = new Uint8Array(await (decode.mock.calls[0][0] as Blob).arrayBuffer())
    const at = 2 + 4 + 6 + 8 + 2 + 8
    return bytes[at] + bytes[at + 1]
  }

  it.each([true, false])(
    "turns a preview with its own orientation tag exactly once (little-endian: %s)",
    async le => {
      const input = raw(tagged(6, le))
      await decodeEmbeddedPreview(input, 6)
      expect(await handed()).toBe(1) // the browser must not turn it: it applies the tag whatever it is told
      expect(canvasSize).toEqual([H, W])
      expect(at(0, 0)).toEqual([H, 0])
      expect(new Uint8Array(input)).toEqual(new Uint8Array(raw(tagged(6, le)))) // the file's bytes stay as they were
    }
  )

  it("uses the preview's own tag when the RAW's orientation is unknown", async () => {
    await decodeEmbeddedPreview(raw(tagged(8)))
    expect(await handed()).toBe(1)
    expect(at(0, 0)).toEqual([0, W])
  })

  it("keeps the unturned preview when there is no 2D context", async () => {
    hasContext = false
    expect(await decodeEmbeddedPreview(raw(jpeg(30_000)), 6)).toBe(stored)
    expect(stored.close).not.toHaveBeenCalled()
  })

  it("tries the next stream when the browser rejects the largest one", async () => {
    decode.mockRejectedValueOnce(new Error("exotic"))
    const small = jpeg(30_000)
    expect(await decodeEmbeddedPreview(raw(small, jpeg(60_000)))).toBe(stored)
    expect((decode.mock.calls[1][0] as Blob).size).toBe(small.length)
  })

  it("throws after four undecodable streams, or with none at all", async () => {
    decode.mockRejectedValue(new Error("no"))
    const five = raw(...Array.from({ length: 5 }, () => jpeg(20_000)))
    await expect(decodeEmbeddedPreview(five)).rejects.toThrow("no decodable embedded JPEG preview")
    expect(decode).toHaveBeenCalledTimes(4)
    await expect(decodeEmbeddedPreview(new ArrayBuffer(100))).rejects.toThrow("no decodable")
  })
})
