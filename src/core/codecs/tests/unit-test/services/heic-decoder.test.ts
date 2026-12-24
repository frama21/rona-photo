/** What the HEIC decoder does with libheif: budget check before allocation, errors, and freeing every image. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { decodeHeic, heifRaster } from "../../../decode/services/heic-decoder.service"
import { decodeRaster } from "../../../decode/services/raster-decode.service"

const heif = { images: [] as unknown[], inits: 0 }

// The C API the 10/12-bit path calls, over a small fake heap.
const NCLX = 0x6e636c78
const memory = new ArrayBuffer(4096)
const HEAPU8 = new Uint8Array(memory)
const HEAP32 = new Int32Array(memory)

const deep = { bits: 10, width: 2, height: 1, nclx: null as number[] | null, icc: 0, fail: "", noMemory: false }
const freed: string[] = []
let next = 16

/** Writes a heif_error and, for a successful call, the returned pointer. */
function result(name: string, sret: number, out?: number, value = 0): number {
  HEAP32[sret >> 2] = deep.fail === name ? 7 : 0
  if (out) HEAP32[out >> 2] = value
  return 0
}

const lib = {
  HEAPU8,
  HEAP32,
  _malloc: (n: number) => (deep.noMemory ? 0 : (next += Math.ceil(n / 8) * 8 + 8) - n),
  _free: () => 0,
  _heif_context_alloc: () => 1,
  _heif_context_free: () => freed.push("context"),
  _heif_context_read_from_memory: (sret: number) => result("read", sret),
  _heif_context_get_primary_image_handle: (sret: number, _c: number, out: number) =>
    result("handle", sret, out, 2),
  _heif_image_handle_release: () => freed.push("handle"),
  _heif_image_handle_get_width: () => deep.width,
  _heif_image_handle_get_height: () => deep.height,
  _heif_image_handle_get_luma_bits_per_pixel: () => deep.bits,
  _heif_image_handle_get_raw_color_profile_size: () => deep.icc,
  _heif_image_handle_get_raw_color_profile: (sret: number) => result("icc", sret),
  _heif_image_handle_get_color_profile_type: () => (deep.nclx ? NCLX : 0),
  _heif_image_handle_get_nclx_color_profile: (sret: number, _h: number, out: number) => {
    HEAP32.set([1, deep.nclx![0], deep.nclx![1]], 512)
    return result("nclx", sret, out, 2048)
  },
  _heif_nclx_color_profile_free: () => freed.push("nclx"),
  _heif_decode_image: (sret: number, _h: number, out: number) => result("decode", sret, out, 3),
  _heif_image_release: () => freed.push("image"),
  _heif_image_get_width: () => deep.width,
  _heif_image_get_height: () => deep.height,
  _heif_image_get_bits_per_pixel_range: () => deep.bits,
  _heif_image_get_plane_readonly: (_i: number, _ch: number, stride: number) => {
    HEAP32[stride >> 2] = 16
    new Uint16Array(memory, 3000, 6).set([0, 1, 2, 3, 512, 1023])
    return 3000
  }
}
await mockModule("libheif-js/libheif-wasm/libheif-bundle.mjs", () => ({
  default: () => {
    heif.inits++
    return {
      ...lib,
      ready: Promise.resolve(),
      HeifDecoder: class {
        decode() {
          return heif.images
        }
      }
    }
  }
}))

beforeEach(() => {
  Object.assign(deep, { bits: 10, width: 2, height: 1, nclx: null, icc: 0, fail: "", noMemory: false })
  freed.length = 0
  next = 16
})

const allocated: number[][] = []
const createBitmap = vi.fn(async (d: unknown) => d as ImageBitmap)
beforeEach(() => {
  allocated.length = 0
  createBitmap.mockClear()
  stubGlobal(
    "ImageData",
    class {
      constructor(
        public width: number,
        public height: number
      ) {
        allocated.push([width, height])
      }
    }
  )
  stubGlobal("createImageBitmap", createBitmap)
})

const image = (width: number, height: number, ok = true) => ({
  get_width: () => width,
  get_height: () => height,
  display: (target: unknown, done: (r: unknown) => void) => done(ok ? target : null),
  free: vi.fn()
})
const file = () => new File([new Uint8Array(8)], "a.heic")

describe("decodeHeic", () => {
  it("renders the first (primary) image, frees all of them and initialises libheif once", async () => {
    const primary = image(40, 30)
    const aux = image(8, 6)
    heif.images = [primary, aux]
    const out = await decodeHeic(file())
    expect([out.width, out.height]).toEqual([40, 30])
    await decodeHeic(file())
    expect(heif.inits).toBe(1)
    expect(primary.free).toHaveBeenCalledTimes(2)
    expect(aux.free).toHaveBeenCalledTimes(2)
  })

  it("rejects a file without images", async () => {
    heif.images = []
    await expect(decodeHeic(file())).rejects.toThrow("No image found")
  })

  it.each([
    [0, 10, "no usable dimensions"],
    [10, 0, "no usable dimensions"],
    [30_000, 30_000, "too large"]
  ])("rejects a declared %i×%i image before allocating pixels", async (w, h, message) => {
    const bad = image(w, h)
    heif.images = [bad]
    await expect(decodeHeic(file())).rejects.toThrow(message)
    expect(allocated).toEqual([])
    expect(bad.free).toHaveBeenCalledTimes(1)
  })

  it("rejects and still frees when libheif cannot render", async () => {
    const bad = image(4, 4, false)
    heif.images = [bad]
    await expect(decodeHeic(file())).rejects.toThrow("HEIC decode failed")
    expect(createBitmap).not.toHaveBeenCalled()
    expect(bad.free).toHaveBeenCalledTimes(1)
  })
})

describe("heifRaster", () => {
  it("reads the deep samples and frees everything", async () => {
    const raster = await heifRaster(new Uint8Array(4))
    expect(raster).toMatchObject({
      width: 2,
      height: 1,
      bits: 10,
      max: 1023,
      stride: 8,
      orientation: 1,
      color: null
    })
    expect([...raster!.data.subarray(0, 6)]).toEqual([0, 1, 2, 3, 512, 1023])
    expect(freed).toEqual(["image", "handle", "context"])
  })

  it("is reached through the dispatcher", async () => {
    const out = await decodeRaster(new ArrayBuffer(4), "heif")
    expect(out).toMatchObject({ fullWidth: 2, fullHeight: 1, raster: { bits: 10 } })
  })

  it("converts the colour an nclx box names", async () => {
    deep.nclx = [12, 13]
    expect((await heifRaster(new Uint8Array(4)))!.color!.matrix).not.toBeNull()
    expect(freed).toContain("nclx")
  })

  it.each([
    ["an 8-bit image", { bits: 8 }],
    ["PQ", { nclx: [9, 16] }],
    ["unknown primaries", { nclx: [99, 13] }],
    ["an unreadable nclx box", { nclx: [1, 13], fail: "nclx" }],
    ["a lookup-table ICC profile", { icc: 200 }]
  ])("is null for %s", async (_why, over) => {
    Object.assign(deep, over)
    const raster = await heifRaster(new Uint8Array(4))
    // An unreadable nclx box leaves the colour unknown to be sRGB; the others have nothing to give.
    if (deep.fail === "nclx") expect(raster!.color).toBeNull()
    else expect(raster).toBeNull()
    expect(freed).toContain("handle")
  })

  it.each([
    ["read", "libheif error 7"],
    ["handle", "libheif error 7"],
    ["decode", "libheif error 7"]
  ])("throws when %s fails", async (fail, message) => {
    deep.fail = fail
    await expect(heifRaster(new Uint8Array(4))).rejects.toThrow(message)
    expect(freed).toContain("context")
  })

  it("refuses a huge declared size, empty pixels and no memory", async () => {
    deep.width = deep.height = 30_000
    await expect(heifRaster(new Uint8Array(4))).rejects.toThrow("too large")
    deep.width = 0
    deep.height = 1
    await expect(heifRaster(new Uint8Array(4))).rejects.toThrow("no usable dimensions")
    deep.width = 100
    await expect(heifRaster(new Uint8Array(4))).rejects.toThrow("no pixels")
    deep.noMemory = true
    await expect(heifRaster(new Uint8Array(4))).rejects.toThrow("out of memory")
  })
})
