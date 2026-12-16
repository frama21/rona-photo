import { describe, it, expect, vi, afterEach } from "vitest"
import { makeCanvas } from "../../../canvas.helpers"

afterEach(() => vi.unstubAllGlobals())

describe("makeCanvas", () => {
  it("uses OffscreenCanvas where it exists", () => {
    class Fake {
      constructor(
        public width: number,
        public height: number
      ) {}
    }
    vi.stubGlobal("OffscreenCanvas", Fake)
    const canvas = makeCanvas(30, 20)
    expect(canvas).toBeInstanceOf(Fake)
    expect([canvas.width, canvas.height]).toEqual([30, 20])
  })

  it("falls back to a detached <canvas> of the same size", () => {
    vi.stubGlobal("OffscreenCanvas", undefined)
    const canvas = makeCanvas(30, 20)
    expect(canvas).toBeInstanceOf(HTMLCanvasElement)
    expect([canvas.width, canvas.height]).toEqual([30, 20])
    expect((canvas as HTMLCanvasElement).isConnected).toBe(false)
  })
})
