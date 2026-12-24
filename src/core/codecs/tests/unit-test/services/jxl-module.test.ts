/** The rona-jxl wasm (jxl-rs) and its glue, on tiny lossless fixtures made with cjxl. */
import { describe, it, expect, vi, afterEach } from "bun:test"
import { readFileSync } from "node:fs"
import createRonaJxl from "../../../decode/vendor/jxl/rona-jxl.mjs"

const wasmBinary = readFileSync("src/core/codecs/decode/vendor/jxl/rona-jxl.wasm")
const load = (name: string) => new Uint8Array(readFileSync(`src/test/fixtures/photo-formats/jxl/${name}.jxl`))
const options = { format: "u16", channels: 3, applyOrientation: true, maxPixels: 1e6 } as const
const rgb = Uint16Array.from({ length: 16 * 8 * 3 }, (_, i) => (i * 1237) % 65536)

describe("rona-jxl", () => {
  afterEach(() => vi.restoreAllMocks())

  it("returns lossless 16-bit samples unchanged, from a codestream and a container", async () => {
    const jxl = await createRonaJxl({ wasmBinary })
    for (const name of ["rgb16-bare", "rgb16-box", "rgb16-bare"]) {
      const image = jxl.decode(load(name), options)
      expect([image.width, image.height, image.bitsPerSample]).toEqual([16, 8, 16])
      expect(image.data).toEqual(rgb)
      expect(image.colorEncoding?.name).toBe("srgb")
    }
  })

  it("keeps the native range of 14-bit grey and widens it to RGBA", async () => {
    const jxl = await createRonaJxl({ wasmBinary })
    const grey = load("grey14")
    expect(jxl.info(grey, 1e6)).toMatchObject({ bitsPerSample: 14, channels: 1, hasAlpha: false, isXyb: false })
    const one = jxl.decode(grey, { ...options, channels: 1 })
    expect(one.data).toEqual(Uint16Array.from({ length: 128 }, (_, i) => (i * 129) % 16384))
    const four = jxl.decode(grey, { ...options, channels: 4 })
    expect(Array.from(four.data.subarray(4, 8))).toEqual([129, 129, 129, 16383])
  })

  it("applies the header orientation only on request", async () => {
    const jxl = await createRonaJxl({ wasmBinary })
    const bytes = load("orient6")
    expect(jxl.info(bytes, 1e6)).toMatchObject({ width: 64, height: 40, orientation: 6 })
    const upright = jxl.decode(bytes, { ...options, format: "u8" })
    const stored = jxl.decode(bytes, { ...options, format: "u8", applyOrientation: false })
    expect([upright.width, upright.height, stored.width, stored.height]).toEqual([40, 64, 64, 40])
    // stored top-left ends up top-right after a 90° clockwise turn
    expect(upright.data.subarray(39 * 3, 40 * 3)).toEqual(stored.data.subarray(0, 3))
  })

  it("throws on bad input and stays usable", async () => {
    const jxl = await createRonaJxl({ wasmBinary })
    const bytes = load("rgb16-bare")
    expect(() => jxl.decode(bytes.subarray(0, bytes.length - 1), options)).toThrow("truncated")
    expect(() => jxl.decode(new Uint8Array(64), options)).toThrow("rona-jxl:")
    expect(() => jxl.decode(bytes, { ...options, maxPixels: 127 })).toThrow("exceeds the limit")
    expect(() => jxl.decode(bytes, { ...options, channels: 1 })).toThrow("colour image")
    expect(() => jxl.info(bytes, 0)).toThrow("maxPixels")
    expect(jxl.decode(bytes, options).data).toEqual(rgb)
    jxl.dispose()
    expect(() => jxl.info(bytes, 1e6)).toThrow("disposed")
  })

  it("marks the instance dead when the wasm traps", async () => {
    const trap = () => {
      throw new WebAssembly.RuntimeError("unreachable")
    }
    vi.spyOn(WebAssembly, "instantiate").mockResolvedValue({ instance: { exports: { rj_input: trap } } } as never)
    const jxl = await createRonaJxl({ wasmBinary })
    expect(() => jxl.info(new Uint8Array(4), 1e6)).toThrow("crashed")
    expect(jxl.dead).toBe(true)
  })
})
