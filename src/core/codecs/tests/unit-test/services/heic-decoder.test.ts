/** What the HEIC decoder does with libheif: budget check before allocation, errors, and freeing every image. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { decodeHeic } from "../../../decode/services/heic-decoder.service"

const heif = { images: [] as unknown[], inits: 0 }
await mockModule("libheif-js/libheif-wasm/libheif-bundle.mjs", () => ({
  default: () => {
    heif.inits++
    return {
      ready: Promise.resolve(),
      HeifDecoder: class {
        decode() {
          return heif.images
        }
      }
    }
  }
}))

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
