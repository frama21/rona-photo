/** The vendored JPEG 2000 decoder (hayro-jpeg2000). Expected hashes are of opj_decompress 2.5.3 output, interleaved. */
import { describe, it, expect, beforeAll } from "bun:test"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import createRonaJp2, { type RonaJp2Module } from "../../../decode/vendor/jp2/rona-jp2.mjs"

const wasm = readFileSync("src/core/codecs/decode/vendor/jp2/rona-jp2.wasm")
const fixture = (name: string) => readFileSync(`src/test/fixtures/photo-formats/jp2/${name}`)
const hash = (data: Uint8Array | Uint16Array) =>
  createHash("sha256")
    .update(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
    .digest("hex")

let jp2: RonaJp2Module
beforeAll(async () => {
  jp2 = await createRonaJp2({ wasmBinary: wasm })
})

describe("rona-jp2", () => {
  it.each([
    ["rgb8.jp2", 3, 8, "srgb", false, "3b7267d70a7edb9da0b5664784e9acc2e3c4021d1e8168c53ab3132c7c4a9969"],
    ["grey16.j2k", 1, 16, "grey", false, "8c01ac85ceee4756720433ce73ee1a9d5232217a98f68f12a5bda5af449238c2"],
    ["rgba8.jp2", 4, 8, "srgb", true, "ee1afaf3b1e7acf4bc930c3904550f8bd0a0e5409f8cd4eccb08d121edfd3514"],
    ["ycc420.j2k", 3, 8, "srgb", false, "7ba9473c3a112b51b84e152c8806bb67b5db702d5133abfe4f268b8d2b4cd7ff"]
  ] as const)(
    "decodes %s sample for sample",
    (name, components, bitsPerSample, colorSpace, hasAlpha, expected) => {
      const image = jp2.decode(fixture(name))
      expect(image).toMatchObject({ width: 32, height: 24, components, bitsPerSample, colorSpace, hasAlpha })
      expect(image.data).toBeInstanceOf(bitsPerSample > 8 ? Uint16Array : Uint8Array)
      expect(hash(image.data)).toBe(expected)
    }
  )

  it("reads the header and decodes a reduced preview", () => {
    expect(jp2.info(fixture("ycc420.j2k"))).toMatchObject({ colorSpace: "ycc", resolutions: 3, iccProfile: null })
    expect(jp2.decode(fixture("rgb8.jp2"), { reduce: 1 })).toMatchObject({ width: 16, height: 12 })
    expect(jp2.decode(fixture("rgb8.jp2"), { reduce: 9 })).toMatchObject({ width: 8, height: 6 })
  })

  it("throws on bad input and keeps working", () => {
    const good = fixture("rgb8.jp2")
    expect(() => jp2.decode(good.subarray(0, good.length / 2))).toThrow("jp2: truncated file")
    // Cut by a few bytes: the decoder alone would return a partial picture.
    expect(() => jp2.decode(good.subarray(0, good.length - 4))).toThrow("jp2: truncated file")
    expect(() => jp2.decode(new Uint8Array(100))).toThrow("jp2: not a JPEG 2000 file")
    expect(() => jp2.info(new Uint8Array(0))).toThrow("jp2: empty input")
    expect(() => jp2.decode(good, { maxPixels: 100 })).toThrow("jp2: image exceeds maxPixels")
    expect(jp2.decode(good).data.length).toBe(32 * 24 * 3)
  })
})
