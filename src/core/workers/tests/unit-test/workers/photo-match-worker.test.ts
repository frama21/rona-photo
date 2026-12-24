/** The photo-match worker against a fake worker scope, with the real fit. */
import { describe, expect, it, vi } from "bun:test"
import { stubGlobal } from "@/test/globals"

const postMessage = vi.fn()
const scope: { onmessage?: (e: unknown) => Promise<void>; postMessage: typeof postMessage } = { postMessage }
stubGlobal("self", scope)
await import("../../../photo-match.worker")

const color = { camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1], asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
const pixels = { blocks: new Uint8ClampedArray(256 * 144 * 4), fine: new Uint8ClampedArray(128 * 72 * 4) }

describe("photo-match worker", () => {
  it("answers with the fit's result", async () => {
    const linear = { kind: "linear", width: 8, height: 8, data: new Uint16Array(256), color }
    await scope.onmessage!({ data: { linear, ...pixels } })
    expect(postMessage).toHaveBeenLastCalledWith({ type: "result", result: null })
  })

  it("fits without slicing, the worker's thread being its own", async () => {
    postMessage.mockClear()
    const linear = { width: 8, height: 8, data: new Uint16Array(256), color }
    const blocks = new Uint8ClampedArray(256 * 144 * 4).fill(128)
    const fine = new Uint8ClampedArray(128 * 72 * 4).fill(128)
    await scope.onmessage!({ data: { linear, blocks, fine } })
    expect(postMessage).toHaveBeenLastCalledWith({ type: "result", result: null })
  }, 30_000)

  it("answers with the error when the fit throws", async () => {
    await scope.onmessage!({ data: { linear: null, ...pixels } })
    expect(postMessage).toHaveBeenLastCalledWith({ type: "error", message: expect.any(String) })
  })
})
