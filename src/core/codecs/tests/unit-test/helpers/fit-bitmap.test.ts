/** Scaling a decoded bitmap down to a long-edge limit. */
import { describe, it, expect, vi, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { fitBitmap } from "../../../decode/helpers/fit-bitmap.helpers"

afterEach(() => unstubAllGlobals())
const bitmap = (width: number, height: number) => ({ width, height, close: vi.fn() })

describe("fitBitmap", () => {
  it.each([undefined, 0, 400, 500])("returns the input untouched for a limit of %s", async max => {
    const resize = vi.fn()
    stubGlobal("createImageBitmap", resize)
    const src = bitmap(400, 300)
    expect(await fitBitmap(src as unknown as ImageBitmap, max)).toBe(src)
    expect(resize).not.toHaveBeenCalled()
    expect(src.close).not.toHaveBeenCalled()
  })

  it("resizes by the long edge, keeps at least one pixel, and closes the input", async () => {
    const out = bitmap(100, 1)
    const resize = vi.fn(async () => out)
    stubGlobal("createImageBitmap", resize)
    const src = bitmap(1, 4000)
    expect(await fitBitmap(src as unknown as ImageBitmap, 100)).toBe(out)
    expect(resize).toHaveBeenCalledWith(src, { resizeWidth: 1, resizeHeight: 100, resizeQuality: "high" })
    expect(src.close).toHaveBeenCalledTimes(1)
  })
})
