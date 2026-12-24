/** JPEG 2000 rasters: CMYK becomes sRGB; several tiles and an image offset decode like one tile. */
import "@/test/node-env"
import { describe, it, expect } from "bun:test"
import { readFileSync } from "node:fs"
import { jp2Raster } from "../../../decode/services/jp2-decoder.service"

const fixture = (name: string) => readFileSync(`src/test/fixtures/photo-formats/jp2/${name}`)

describe("jp2Raster", () => {
  it.each([
    ["cmyk8.jp2", 32, 24, 8],
    ["cmyk16-icc.jp2", 32, 24, 16],
    ["cmyk-palette.jp2", 32, 24, 8]
  ] as const)("turns %s into an sRGB raster", async (name, width, height, bits) => {
    const { raster } = await jp2Raster(fixture(name))
    expect(raster).toMatchObject({ width, height, bits, channels: 3, stride: width * 3, color: null })
    expect(raster.data).toHaveLength(width * height * 3)
    expect(raster).not.toHaveProperty("alpha")
    // Every sample file starts with a patch of no ink: paper white.
    expect([...raster.data!.subarray(0, 3)]).toEqual(Array(3).fill(2 ** bits - 1))
  })

  it("previews a CMYK file at a reduced size", async () => {
    const { raster, fullWidth } = await jp2Raster(fixture("cmyk8.jp2"), 16)
    expect([raster.width, fullWidth, raster.channels]).toEqual([16, 32, 3])
  })

  it("refuses a CMYK declaration over three components", async () => {
    const file = Uint8Array.from(fixture("rgb8.jp2"))
    const colr = Buffer.from(file).indexOf("colr")
    file[colr + 10] = 12 // the enumerated colour space
    await expect(jp2Raster(file)).rejects.toThrow("jp2: CMYK without four components")
  })

  it.each(["tiles.j2k", "offset.j2k"])("decodes %s", async name => {
    const { raster } = await jp2Raster(fixture(name))
    expect(raster).toMatchObject({ width: 32, height: 24, channels: 3 })
    // Both hold the same picture, losslessly.
    expect(raster.data).toEqual((await jp2Raster(fixture("tiles.j2k"))).raster.data)
  })
})
