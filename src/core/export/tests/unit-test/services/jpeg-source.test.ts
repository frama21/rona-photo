// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import createRonaJpeg from "../../../../codecs/encode/vendor/jpeg-turbo/rona-jpeg.mjs"
import { createJpegEncoder } from "../../../../codecs/encode/services/streaming-jpeg.service"
import { iccProfileFor } from "../../../../codecs/encode/services/icc-profiles.service"
import { memorySink } from "../../../../storage/services/byte-sink.service"
import { memoryTileBacking, SourceTileCache } from "../../../services/source-tile-cache.service"
import { streamJpegIntoCache } from "../../../services/jpeg-source.service"
import { isSrgbProfile, jpegIccProfile } from "../../../helpers/jpeg-icc.helpers"
import { orientedSize, orientStrip } from "../../../helpers/orientation.helpers"
import { SOURCE_TILE } from "../../../constants/export-profile.constants"

const wasm = readFileSync("src/core/codecs/encode/vendor/jpeg-turbo/rona-jpeg.wasm")
const load = () => createRonaJpeg({ wasmBinary: wasm })

/**
 * Where stored pixel (x, y) is displayed under an EXIF orientation (the reference mapping).
 * @param o - Orientation.
 * @param x - Stored x.
 * @param y - Stored y.
 * @param w - Stored width.
 * @param h - Stored height.
 * @returns Displayed x and y.
 */
function reference(o: number, x: number, y: number, w: number, h: number): [number, number] {
  switch (o) {
    case 2:
      return [w - 1 - x, y]
    case 3:
      return [w - 1 - x, h - 1 - y]
    case 4:
      return [x, h - 1 - y]
    case 5:
      return [y, x]
    case 6:
      return [h - 1 - y, x]
    case 7:
      return [h - 1 - y, w - 1 - x]
    case 8:
      return [y, w - 1 - x]
    default:
      return [x, y]
  }
}

describe("orientStrip", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    "places every pixel like the browser for orientation %i, strip by strip",
    o => {
      const w = 7
      const h = 5
      const shown = orientedSize(w, h, o)
      const out = new Uint32Array(shown.width * shown.height)
      for (const [y0, rows] of [
        [0, 2],
        [2, 3]
      ] as const) {
        const strip = new Uint32Array(w * rows)
        for (let r = 0; r < rows; r++) for (let x = 0; x < w; x++) strip[r * w + x] = (y0 + r) * w + x + 1
        const { rect, pixels } = orientStrip(new Uint8Array(strip.buffer), w, h, y0, rows, o)
        const px = new Uint32Array(pixels.buffer, pixels.byteOffset, rect.width * rect.height)
        for (let y = 0; y < rect.height; y++)
          for (let x = 0; x < rect.width; x++)
            out[(rect.y + y) * shown.width + rect.x + x] = px[y * rect.width + x]
      }
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const [dx, dy] = reference(o, x, y, w, h)
          expect(out[dy * shown.width + dx]).toBe(y * w + x + 1)
        }
    }
  )
})

/**
 * A smooth RGBA gradient encoded as JPEG by our encoder.
 * @param w - Width.
 * @param h - Height.
 * @param icc - Optional ICC profile to embed.
 * @returns The JPEG and its source pixels.
 */
async function jpeg(w: number, h: number, icc?: Uint8Array) {
  const px = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) px.set([(x * 255) / w, (y * 255) / h, 128, 255], (y * w + x) * 4)
  const enc = createJpegEncoder(memorySink(1 << 26, "image/jpeg"), load)
  await enc.begin({ width: w, height: h, ppi: 0, bitDepth: 8, quality: 100, icc })
  await enc.writeRows(px, h)
  return { blob: await enc.finish(), px }
}

describe("streamJpegIntoCache", () => {
  it("decodes scanlines straight into the cache, across strips, close to the source", async () => {
    const w = 64
    const h = SOURCE_TILE + 40
    const { blob, px } = await jpeg(w, h)
    const cache = await streamJpegIntoCache(
      blob,
      1,
      async (cw, ch) => new SourceTileCache(cw, ch, 4, memoryTileBacking()),
      load
    )
    expect(cache).not.toBeNull()
    const got = await cache!.readRegion({ x: 0, y: 0, width: w, height: h })
    let max = 0
    for (let i = 0; i < px.length; i += 4)
      for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(got[i + c] - px[i + c]))
    expect(max).toBeLessThanOrEqual(6)
  })

  it("applies the EXIF orientation (6 = rotate 90° clockwise)", async () => {
    const { blob } = await jpeg(40, 24)
    const straight = await streamJpegIntoCache(
      blob,
      1,
      async (cw, ch) => new SourceTileCache(cw, ch, 4, memoryTileBacking()),
      load
    )
    const turned = await streamJpegIntoCache(
      blob,
      6,
      async (cw, ch) => new SourceTileCache(cw, ch, 4, memoryTileBacking()),
      load
    )
    expect([turned!.width, turned!.height]).toEqual([24, 40])
    const a = await straight!.readRegion({ x: 0, y: 23, width: 1, height: 1 }) // stored bottom-left
    const b = (await turned!.readRegion({ x: 0, y: 0, width: 1, height: 1 })).slice() // displayed top-left
    expect(Array.from(b)).toEqual(Array.from(a))
  })

  it("leaves wide-gamut files to the browser's colour management", async () => {
    const { blob } = await jpeg(16, 16, iccProfileFor("display-p3")!)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(isSrgbProfile(jpegIccProfile(bytes)!)).toBe(false)
    expect(
      await streamJpegIntoCache(
        blob,
        1,
        async () => {
          throw new Error("must not open")
        },
        load
      )
    ).toBeNull()
  })

  it("does not take a profile without a description for sRGB", () => {
    const icc = new Uint8Array(200)
    icc.set([0x52, 0x47, 0x42, 0x20], 16) // 'RGB '
    new DataView(icc.buffer).setUint32(128, 1)
    icc.set([0x63, 0x70, 0x72, 0x74], 132) // 'cprt' only
    icc.set(new TextEncoder().encode("sRGB"), 150)
    expect(isSrgbProfile(icc)).toBe(false)
  })

  it("frees the cache and the decoder when the scanlines are truncated", async () => {
    const freed: number[] = []
    let ended = 0
    let next = 8
    const fake = {
      HEAPU8: new Uint8Array(1 << 20),
      _enc_alloc: (n: number) => (next += n) - n,
      _enc_free: (p: number) => void freed.push(p),
      _dec_begin: () => 0,
      _dec_width: () => 4,
      _dec_height: () => 4,
      _dec_rows: () => 1,
      _dec_end: () => void ended++
    }
    const cache = new SourceTileCache(4, 4, 4, memoryTileBacking())
    const dispose = vi.spyOn(cache, "dispose")
    await expect(
      streamJpegIntoCache(
        new Blob([new Uint8Array(4)]),
        1,
        async () => cache,
        async () => fake as never
      )
    ).rejects.toThrow("truncated")
    expect(dispose).toHaveBeenCalled()
    expect([ended, freed.length]).toEqual([1, 2])
  })

  it("recognises an sRGB profile by its description", () => {
    const icc = new Uint8Array(200)
    icc.set([0x52, 0x47, 0x42, 0x20], 16) // 'RGB '
    new DataView(icc.buffer).setUint32(128, 1)
    icc.set([0x64, 0x65, 0x73, 0x63], 132) // 'desc'
    new DataView(icc.buffer).setUint32(136, 150)
    new DataView(icc.buffer).setUint32(140, 30)
    icc.set(new TextEncoder().encode("desc....sRGB IEC61966-2.1"), 150)
    expect(isSrgbProfile(icc)).toBe(true)
  })
})
