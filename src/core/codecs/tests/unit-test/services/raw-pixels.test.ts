/** What an import takes from an opened LibRaw file: the camera's JPEG only when it is announced large and is one. */
import "@/test/node-env"
import { describe, it, expect, vi } from "bun:test"
import { readImportSource, readPixels, toLinear } from "../../../decode/services/raw-pixels.service"
import { NEW_FORMAT_BASELINE_EV } from "@/core/color/constants"
import type { LibRawInstance } from "../../../decode/types/raw-decoder.types"

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 0])
const PIXELS = { bits: 16, width: 2, height: 1, colors: 3, data: new Uint16Array(6) }

const libraw = (meta: Record<string, unknown> | undefined, thumb: () => unknown, image: unknown = PIXELS) => {
  const fake = {
    metadata: vi.fn(async () => meta),
    thumbnailData: vi.fn(async () => thumb()),
    imageData: vi.fn(async () => image)
  }
  return { fake, raw: fake as unknown as LibRawInstance }
}

describe("readPixels", () => {
  it.each([
    ["nothing", null],
    ["8-bit data", { ...PIXELS, bits: 8 }],
    ["a byte array", { ...PIXELS, data: new Uint8Array(6) }]
  ])("rejects when LibRaw returns %s", async (_name, image) => {
    await expect(readPixels(libraw({}, () => null, image).raw)).rejects.toThrow("no 16-bit image data")
  })
})

describe("readImportSource", () => {
  const large = { thumb_format: "jpeg", thumb_width: 1616, thumb_height: 1080 }

  it.each(["jpeg", "unknown"])(
    "takes a large embedded preview announced as %s, without demosaicing",
    async fmt => {
      const meta = { ...large, thumb_format: fmt }
      const { fake, raw } = libraw(meta, () => ({ format: "jpeg", data: JPEG }))
      expect(await readImportSource(raw, "a.cr2")).toEqual({ meta, jpeg: JPEG })
      expect(fake.imageData).not.toHaveBeenCalled()
    }
  )

  it.each([
    ["no metadata", undefined],
    ["a small thumbnail", { thumb_format: "jpeg", thumb_width: 512, thumb_height: 384 }],
    ["no announced size", { thumb_format: "jpeg" }],
    ["a bitmap thumbnail", { ...large, thumb_format: "bitmap" }]
  ])("does not even unpack the thumbnail with %s", async (_name, meta) => {
    const { fake, raw } = libraw(meta, () => ({ format: "jpeg", data: JPEG }))
    const out = await readImportSource(raw, "a.dng")
    expect(fake.thumbnailData).not.toHaveBeenCalled()
    expect(out).toMatchObject({ pixels: { width: 2, height: 1, colors: 3 } })
  })

  it.each([
    ["is missing", () => undefined],
    ["is not a JPEG format", () => ({ format: "bitmap", data: JPEG })],
    ["has no JPEG marker", () => ({ format: "jpeg", data: new Uint8Array(6) })],
    [
      "cannot be unpacked",
      () => {
        throw new Error("corrupt")
      }
    ]
  ])("demosaics when the announced preview %s", async (_name, thumb) => {
    const out = await readImportSource(libraw(large, thumb).raw, "a.cr2")
    expect(out).not.toHaveProperty("jpeg")
    expect(out).toMatchObject({ pixels: { width: 2, height: 1 } })
  })
})

describe("toLinear", () => {
  it("gives a newly supported format its own baseline exposure, by the file's name", async () => {
    const meta = { normalized_make: "Canon", camera_model: "EOS 10D" }
    const linear = await toLinear({ ...PIXELS, data: new Uint16Array(6) }, meta, undefined, undefined, "a.crw")
    expect(linear.color.baselineExposure).toBe(NEW_FORMAT_BASELINE_EV["canon crw"])
  })
})
