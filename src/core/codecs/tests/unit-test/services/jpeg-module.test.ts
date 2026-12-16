/** The default encoder loader: the wasm factory runs once, on first use. */
import { describe, it, expect, vi } from "vitest"
import { loadJpegModule } from "../../../encode/services/streaming-jpeg.service"

const factory = vi.hoisted(() => vi.fn(async () => ({ loaded: true })))
vi.mock("../../../encode/vendor/jpeg-turbo/rona-jpeg.mjs", () => ({ default: factory }))

describe("loadJpegModule", () => {
  it("builds the libjpeg-turbo module once and hands the same one out again", async () => {
    expect(factory).not.toHaveBeenCalled()
    const first = loadJpegModule()
    expect(loadJpegModule()).toBe(first)
    expect(await first).toEqual({ loaded: true })
    expect(factory).toHaveBeenCalledOnce()
  })
})
