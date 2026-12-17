/** `createRenderer` when the WebGPU backend itself throws (not just reports itself unavailable): WebGL2 still wins. */
import { afterEach, describe, it, expect } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { fakeGl } from "../../../../test/render-fake-gl"

await mockModule("@/core/render/services/webgpu-renderer.service", () => ({
  WebGPURenderer: class {
    isAvailable = true
    ready = () => Promise.reject(new Error("device lost during init"))
    dispose = () => undefined
  }
}))

afterEach(() => unstubAllGlobals())

describe("createRenderer when WebGPU throws", () => {
  it.each(["webgpu", "auto"] as const)("falls back to WebGL2 for %s", async preference => {
    stubGlobal("navigator", { gpu: { requestAdapter: async () => ({}) } })
    const { createRenderer } = await import("../../services/renderer.service")
    expect((await createRenderer(fakeGl().canvas, preference))?.backend).toBe("webgl2")
  })
})
