import { describe, it, expect, vi } from "vitest"
import { buildLibRawLinearLut } from "../../color/helpers/raw-transfer.helpers"
import {
  buildLinearImage,
  buildLinearImageAsync,
  linearToDisplayRgba,
  linearToDisplayRgbaAsync
} from "../../color/helpers/linear-image.helpers"
import { IDENTITY_MAT3 } from "../../color/constants/raw-color.constants"
import type { RawColor } from "../../color/types/raw-color.types"
import { createSlicer, yieldToMain } from "../../helpers/yield.helpers"

const COLOR: RawColor = { camToSrgb: IDENTITY_MAT3, asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }

/** A deterministic pseudo-random 16-bit RGB image. */
function noise(w: number, h: number): Uint16Array {
  const px = new Uint16Array(w * h * 3)
  let s = 12345
  for (let i = 0; i < px.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    px[i] = s & 0xffff
  }
  return px
}

describe("buildLinearImageAsync", () => {
  const lut = buildLibRawLinearLut()

  it("returns exactly the pixels of the synchronous conversion when it scales down", async () => {
    const src = noise(97, 61)
    const sync = buildLinearImage(src, 97, 61, 3, lut, COLOR, 40)
    const async_ = await buildLinearImageAsync(src, 97, 61, 3, lut, COLOR, 40)
    expect([async_.width, async_.height]).toEqual([sync.width, sync.height])
    expect(Array.from(async_.data)).toEqual(Array.from(sync.data))
  })

  it("matches at full size and for monochrome sensors", async () => {
    const src = noise(16, 9)
    expect(Array.from((await buildLinearImageAsync(src, 16, 9, 3, lut, COLOR)).data)).toEqual(
      Array.from(buildLinearImage(src, 16, 9, 3, lut, COLOR).data)
    )
    const mono = noise(20, 10).subarray(0, 200)
    expect(Array.from((await buildLinearImageAsync(mono, 20, 10, 1, lut, COLOR, 8)).data)).toEqual(
      Array.from(buildLinearImage(mono, 20, 10, 1, lut, COLOR, 8).data)
    )
  })

  it("rejects an unusable image like the synchronous one", async () => {
    await expect(buildLinearImageAsync(new Uint16Array(3), 0, 1, 3, lut, COLOR)).rejects.toThrow()
  })
})

describe("yield helpers", () => {
  it("yieldToMain lets a queued timer run first", async () => {
    const order: string[] = []
    setTimeout(() => order.push("timer"), 0)
    await yieldToMain()
    order.push("after")
    expect(order).toEqual(["timer", "after"])
  })

  it("the slicer yields only once its budget is used up", async () => {
    const now = vi.spyOn(performance, "now")
    now.mockReturnValue(0)
    const tick = createSlicer()
    let ran = false
    setTimeout(() => (ran = true), 0)
    await tick() // still within the budget: no yield
    expect(ran).toBe(false)
    now.mockReturnValue(50)
    await tick() // over budget: hands the thread back
    expect(ran).toBe(true)
    now.mockRestore()
  })
})

describe("linearToDisplayRgba and the photo's camera look (ADR-0032)", () => {
  const lut = buildLibRawLinearLut()
  const img = buildLinearImage(noise(24, 16), 24, 16, 3, lut, COLOR)
  const match = { curve: { contrast: 2, pivot: 0.4, white: 1.6 }, saturation: 1.5, sectors: [] }

  it("renders with the match when given one, the bundled profile without, and the async twin agrees", async () => {
    const bundled = Array.from(linearToDisplayRgba(img))
    const matched = Array.from(linearToDisplayRgba(img, match))
    expect(matched).not.toEqual(bundled)
    expect(Array.from(await linearToDisplayRgbaAsync(img, match))).toEqual(matched)
    expect(Array.from(await linearToDisplayRgbaAsync(img))).toEqual(bundled)
  })
})
