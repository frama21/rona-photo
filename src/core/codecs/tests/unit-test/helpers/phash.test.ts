/** The 8×8 average hash, with the canvas faked to return known pixels. */
import { describe, it, expect, vi, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { computePHash } from "../../../decode/helpers/phash.helpers"

const drawImage = vi.fn()
/** OffscreenCanvas whose 8×8 read-back is `colour(x, y)`. */
function canvas(colour?: (x: number, y: number) => [number, number, number]) {
  stubGlobal(
    "OffscreenCanvas",
    class {
      getContext() {
        if (!colour) return null
        const data = new Uint8ClampedArray(8 * 8 * 4)
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) data.set([...colour(x, y), 255], (y * 8 + x) * 4)
        return { drawImage, getImageData: () => ({ data }) }
      }
    }
  )
}
afterEach(() => unstubAllGlobals())
const source = {} as ImageBitmap

describe("computePHash", () => {
  it("sets a bit for every cell at or above the mean brightness, row by row", () => {
    canvas(x => (x < 4 ? [255, 255, 255] : [0, 0, 0]))
    expect(computePHash(source)).toBe("f0f0f0f0f0f0f0f0")
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0, 8, 8)
    canvas((_x, y) => (y < 4 ? [0, 0, 0] : [255, 255, 255]))
    expect(computePHash(source)).toBe("00000000ffffffff")
  })

  it("weighs green over red over blue", () => {
    canvas(x => (x % 2 ? [0, 200, 0] : [200, 0, 0]))
    expect(computePHash(source)).toBe("55".repeat(8))
    canvas(x => (x % 2 ? [0, 0, 200] : [200, 0, 0]))
    expect(computePHash(source)).toBe("aa".repeat(8))
  })

  it("is empty without a 2D context", () => {
    canvas()
    expect(computePHash(source)).toBe("")
  })
})
