/** Thumbnail sizes, the progressive downscale chain and both JPEG encoders, on fake canvases. */
import { describe, it, expect, vi, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { generateThumbnails } from "../../../decode/helpers/thumbnail-generator.helpers"

afterEach(() => {
  unstubAllGlobals()
  vi.restoreAllMocks()
})
const source = { width: 4000, height: 2000 } as ImageBitmap
const SIZES = [
  { name: "thumb", maxDimension: 200 },
  { name: "preview", maxDimension: 1000 },
  { name: "huge", maxDimension: 9000 }
]

describe("generateThumbnails", () => {
  it("renders largest first, never upscales, and downscales each from the previous one", async () => {
    const drawn: unknown[][] = []
    const encoded: unknown[] = []
    stubGlobal(
      "OffscreenCanvas",
      class {
        constructor(
          public width: number,
          public height: number
        ) {}
        getContext() {
          return { drawImage: (...a: unknown[]) => drawn.push([this, ...a]) }
        }
        async convertToBlob(o: unknown) {
          encoded.push(o)
          return new Blob([`${this.width}`])
        }
      }
    )
    const out = await generateThumbnails(source, SIZES, 0.7)
    expect(out.map(t => [t.name, t.width, t.height])).toEqual([
      ["huge", 4000, 2000],
      ["preview", 1000, 500],
      ["thumb", 200, 100]
    ])
    expect(await out[1].blob.text()).toBe("1000")
    expect(drawn[0][1]).toBe(source)
    expect(drawn[1][1]).toBe(drawn[0][0])
    expect(drawn[2][1]).toBe(drawn[1][0])
    expect(drawn[2].slice(2)).toEqual([0, 0, 200, 100])
    expect(encoded).toEqual(Array(3).fill({ type: "image/jpeg", quality: 0.7 }))
  })

  it("keeps at least one pixel on the short side", async () => {
    stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return { drawImage: () => undefined }
        }
        convertToBlob = async () => new Blob()
      }
    )
    const [t] = await generateThumbnails({ width: 5000, height: 1 } as ImageBitmap, [SIZES[0]])
    expect([t.width, t.height]).toEqual([200, 1])
  })

  it("encodes through toBlob where OffscreenCanvas is missing, and fails when it yields nothing", async () => {
    stubGlobal("OffscreenCanvas", undefined)
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => undefined } as never)
    const blob = new Blob(["jpg"])
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(cb => cb(blob))
    const [t] = await generateThumbnails(source, [SIZES[0]])
    expect(t.blob).toBe(blob)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.85)
    toBlob.mockImplementation(cb => cb(null))
    await expect(generateThumbnails(source, [SIZES[0]])).rejects.toThrow("toBlob failed")
  })
})
