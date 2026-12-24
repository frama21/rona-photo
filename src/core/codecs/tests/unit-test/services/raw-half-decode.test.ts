/** The interim half-size linear decode: developed at half size, no display render, errors reject. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"

const opened: Record<string, unknown>[] = []
const developed: unknown[][] = []
let failOpen = false

await mockModule("@/core/codecs/decode/vendor/libraw/index.js", () => ({
  default: class {
    async open(_buf: Uint8Array, settings: Record<string, unknown>) {
      if (failOpen) throw new Error("bad raw")
      opened.push(settings)
    }
    async metadata() {
      return { width: 100, height: 60, color_data: undefined }
    }
    async runFn(...args: unknown[]) {
      developed.push(args)
      return { bits: 16, width: 50, height: 30, colors: 3, data: new Uint16Array(50 * 30 * 3).fill(20000) }
    }
    dispose() {}
  }
}))
const render = vi.fn()
await mockModule("@/core/render/services/display-render.service", () => ({ renderDisplayBitmap: render }))

beforeEach(() => {
  resetModules()
  opened.length = developed.length = 0
  failOpen = false
  render.mockClear()
  stubGlobal("Worker", class {})
})

const file = () => new File([new Uint8Array(8)], "a.cr2")

describe("decodeRawHalfLinear", () => {
  it("decodes at half size to a linear image and never renders a display bitmap", async () => {
    const { decodeRawHalfLinear } = await import("../../../decode/services/raw-decoder.service")
    const out = await decodeRawHalfLinear(file(), 25)
    expect(opened[0]).toMatchObject({ outputColor: 0, outputBps: 16 })
    expect(opened[0].halfSize).toBeUndefined() // the full decode may take the open file over
    expect(developed).toEqual([["develop", true, 3]])
    expect(out.linear.width).toBe(25)
    expect(out.linear.height).toBe(15)
    expect([out.fullWidth, out.fullHeight]).toEqual([100, 60])
    expect(render).not.toHaveBeenCalled()
  })

  it("rejects when LibRaw fails (no embedded fallback)", async () => {
    failOpen = true
    const { decodeRawHalfLinear } = await import("../../../decode/services/raw-decoder.service")
    await expect(decodeRawHalfLinear(file(), 25)).rejects.toThrow("bad raw")
  })

  it("is exposed as decodeRawInterim", async () => {
    const { decodeRawInterim } = await import("../../../decode/services/decode-image.service")
    expect((await decodeRawInterim(file(), 25))?.linear.kind).toBe("linear")
  })
})
