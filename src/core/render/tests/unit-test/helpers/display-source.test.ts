/** The half-float side of a bitmap, and retouch and texture uploads from it. */
import { describe, it, expect, vi, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { FakeCanvas, stubCanvas } from "../../../../../test/render-fake-canvas"
import { applyRetouch } from "../../../helpers/retouch.helpers"
import { fromHalf, toHalf } from "../../../../color/helpers"
import type { DisplayImage, LinearImage } from "../../../../color/types"
import type { RetouchSpot } from "../../../../entities/edit-settings/types/edit-settings.types"
import { attachDisplayImage, displayImageOf, retouchedSource } from "../../../services/display-registry.service"
import { uploadSourceTexture } from "../../../helpers/gl-texture.helpers"
import { applyRetouchLinear } from "../../../helpers/retouch-linear.helpers"
import { createSourceTexture } from "../../../helpers/webgpu-source.helpers"

afterEach(() => unstubAllGlobals())

/** A 40×40 display image of one colour. */
function filled(r: number, g: number, b: number): DisplayImage {
  const data = new Uint16Array(40 * 40 * 4)
  for (let i = 0; i < data.length; i += 4) data.set([toHalf(r), toHalf(g), toHalf(b), toHalf(1)], i)
  return { kind: "display", width: 40, height: 40, data }
}

const spot = (mode: RetouchSpot["mode"]) =>
  ({ id: "s", mode, srcX: 0.25, srcY: 0.25, dstX: 0.5, dstY: 0.5, radius: 0.1, feather: 0, opacity: 100 }) as const

describe("transparent pixels", () => {
  it("are composited over black by the WebGPU upload and by retouching", () => {
    stubGlobal("GPUTextureUsage", { TEXTURE_BINDING: 1, COPY_DST: 2, RENDER_ATTACHMENT: 4 })
    stubGlobal("ImageData", class {})
    const device = { createTexture: vi.fn(() => ({})), queue: { copyExternalImageToTexture: vi.fn() } }
    createSourceTexture(device as never, { width: 2, height: 1 } as ImageBitmap)
    const [, destination] = device.queue.copyExternalImageToTexture.mock.calls[0] as unknown[]
    expect(destination).toMatchObject({ premultipliedAlpha: true })

    stubCanvas()
    const context = vi.spyOn(FakeCanvas.prototype, "getContext")
    applyRetouch(new FakeCanvas(8, 8) as never, [spot("clone")])
    expect(context.mock.calls[0]).toEqual(["2d", { alpha: false }] as never) // an opaque canvas is black behind
    context.mockRestore()
  })
})

describe("display source", () => {
  it("travels with its bitmap", () => {
    const bitmap = {} as ImageBitmap
    const image = filled(0.5, 0.5, 0.5)
    expect(displayImageOf(bitmap)).toBeUndefined()
    attachDisplayImage(bitmap, image)
    expect(displayImageOf(bitmap)).toBe(image)
    expect(retouchedSource(bitmap, null, [])).toBe(image)
    const linear = { kind: "linear" } as LinearImage
    expect(retouchedSource(bitmap, linear, [])).toBe(linear)
    const plain = {} as ImageBitmap
    expect(retouchedSource(plain, undefined, [])).toBe(plain)
  })

  it("has its red eyes corrected in float, touching nothing else", () => {
    const red = filled(0.86, 0.08, 0.08)
    const out = applyRetouchLinear(red, [spot("redeye")])
    const centre = (20 * 40 + 20) * 4
    expect(out.kind).toBe("display")
    expect(fromHalf(out.data[centre])).toBeLessThan(0.4)
    expect(out.data[0]).toBe(red.data[0])
    expect(fromHalf(red.data[centre])).toBeCloseTo(0.86, 2)
  })

  it("uploads as half floats to both GPUs", () => {
    const image = filled(0.5, 0.5, 0.5)
    const gl = { texImage2D: vi.fn(), texParameteri: vi.fn() }
    expect(uploadSourceTexture(gl as never, image, false)).toBeNull()
    expect(gl.texImage2D.mock.calls[0].at(-1)).toBe(image.data)

    stubGlobal("GPUTextureUsage", { TEXTURE_BINDING: 1, COPY_DST: 2, RENDER_ATTACHMENT: 4 })
    stubGlobal("ImageData", class {})
    const device = { createTexture: vi.fn(() => ({})), queue: { writeTexture: vi.fn() } }
    createSourceTexture(device as never, image)
    expect(device.createTexture.mock.calls[0]).toMatchObject([{ format: "rgba16float" }])
    expect(device.queue.writeTexture.mock.calls[0].slice(1)).toEqual([image.data, { bytesPerRow: 320 }, [40, 40]])
  })
})
