// @vitest-environment node
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import createLumenJpeg from "@/core/codecs/encode/vendor/jpeg-turbo/lumen-jpeg.mjs"
import { createJpegEncoder } from "@/core/codecs/encode/services/streaming-jpeg.service"
import { memorySink } from "@/core/storage/services/byte-sink.service"
import { streamJpegIntoCache } from "@/core/export/services/jpeg-source.service"
import { SourceTileCache, memoryTileBacking } from "@/core/export/services/source-tile-cache.service"
import { orientStrip, orientedSize } from "@/core/export/helpers/orientation.helper"
import { SOURCE_TILE } from "@/core/export/constants/export-profile.constant"
import { isSrgbProfile, jpegIccProfile } from "@/core/export/helpers/jpeg-icc.helper"
import { iccProfileFor } from "@/core/codecs/encode/services/icc-profiles.service"

const wasm = readFileSync("src/core/codecs/encode/vendor/jpeg-turbo/lumen-jpeg.wasm")
const load = () => createLumenJpeg({ wasmBinary: wasm })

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
