/** The JPEG XL and JPEG 2000 rasters through the real decoders, and the dispatcher in front of all four. */
import "@/test/node-env"
import { describe, it, expect } from "bun:test"
import { readFileSync } from "node:fs"
import { jxlColor } from "../../../decode/services/jxl-decoder.service"
import { decodeRaster } from "../../../decode/services/raster-decode.service"
import { tiffFile } from "../helpers/tiff-builder"

const fixture = (name: string) => Uint8Array.from(readFileSync(`src/test/fixtures/photo-formats/${name}`)).buffer

describe("decodeRaster", () => {
  it("keeps all 16 bits of a JPEG XL", async () => {
    const out = await decodeRaster(fixture("jxl/ramp16.jxl"), "jxl")
    expect(out!.raster).toMatchObject({ width: 256, height: 256, bits: 16, channels: 1, max: 65535, color: null })
    expect([...out!.raster.data.subarray(0, 4)]).toEqual([0, 1, 2, 3])
    expect([out!.fullWidth, out!.fullHeight]).toEqual([256, 256])
  })

  it("keeps all 16 bits of a JPEG 2000 and decodes only the size asked for", async () => {
    const full = await decodeRaster(fixture("jp2/grey16.j2k"), "jp2")
    expect(full!.raster).toMatchObject({ width: 32, height: 24, bits: 16, max: 65535 })
    const small = await decodeRaster(fixture("jp2/rgb8.jp2"), "jp2", 16)
    expect(small!.raster).toMatchObject({ width: 16, height: 12, bits: 8 })
    expect([small!.fullWidth, small!.fullHeight]).toEqual([32, 24])
  })

  it("reports the turned size of a rotated file, and passes on what has nothing to add", async () => {
    const turned = tiffFile({ width: 2, height: 1, samples: [1, 2, 3, 4, 5, 6], tags: { 274: 6 } })
    expect(await decodeRaster(turned, "tiff")).toMatchObject({ fullWidth: 1, fullHeight: 2 })
    const eight = tiffFile({ width: 1, height: 1, samples: [1, 2, 3], bits: 8 })
    expect(await decodeRaster(eight, "tiff")).toBeNull()
  })

  it("rejects a damaged file", async () => {
    await expect(decodeRaster(new ArrayBuffer(64), "jxl")).rejects.toThrow()
    await expect(decodeRaster(new ArrayBuffer(64), "jp2")).rejects.toThrow()
  })
})

describe("alpha, as each decoder reports it", () => {
  it.each([
    ["a JPEG XL", "jxl/rgba16-alpha.jxl", "jxl" as const],
    ["a JPEG 2000", "jp2/rgba8.jp2", "jp2" as const]
  ])("keeps it for %s", async (_name, path, format) => {
    const { raster } = (await decodeRaster(fixture(path), format))!
    expect(raster).toMatchObject({ channels: 4, alpha: "straight" })
  })

  it("keeps the 16 bits and the alpha of a JPEG XL together", async () => {
    const { raster } = (await decodeRaster(fixture("jxl/rgba16-alpha.jxl"), "jxl"))!
    expect([raster.data[3], raster.data[7]]).toEqual([32768, 0])
  })

  it.each([
    ["a fourth colour sample", { channels: 4 }, "straight"],
    ["an associated one", { channels: 4, tags: { 338: 1 } }, "premultiplied"],
    ["grey with alpha", { channels: 2, tags: { 338: 2 } }, "straight"],
    ["none", { channels: 3 }, undefined]
  ])("reads a 16-bit TIFF with %s", async (_name, over, alpha) => {
    const tiff = tiffFile({ width: 1, height: 1, samples: [9, 9, 9, 9].slice(0, over.channels), ...over })
    expect((await decodeRaster(tiff, "tiff"))!.raster.alpha).toBe(alpha as never)
  })
})

describe("jxlColor", () => {
  const encoding = (over: object) =>
    ({ name: "other", primaries: "srgb", whitePoint: "d65", transfer: "srgb", gamma: null, ...over }) as never

  it("uses the named encoding, grey and BT.2100 primaries included", () => {
    expect(jxlColor({ colorEncoding: encoding({ name: "grey", primaries: null }), iccProfile: null })).toBeNull()
    const wide = encoding({ primaries: "bt2100", transfer: "linear" })
    expect(jxlColor({ colorEncoding: wide, iccProfile: null })!.matrix).not.toBeNull()
  })

  it("falls back to the profile, and says when nothing is understood", () => {
    const profile = new Uint8Array(200)
    for (const colorEncoding of [encoding({ transfer: "dci" }), null]) {
      expect(jxlColor({ colorEncoding, iccProfile: profile })).toBeUndefined()
    }
    expect(jxlColor({ colorEncoding: encoding({ transfer: "dci" }), iccProfile: null })).toBeUndefined()
    expect(jxlColor({ colorEncoding: encoding({ transfer: "pq" }), iccProfile: profile })).toBeUndefined()
    expect(jxlColor({ colorEncoding: null, iccProfile: null })).toBeNull()
  })
})
