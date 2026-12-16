import { afterEach, describe, expect, it, vi } from "vitest"
import { backendsFor, detectExportCapabilities } from "../../../services/export-capabilities.service"
import type { ExportProfile } from "../../../types/export-profile.types"

const hints = { coarsePointer: false, isIOS: false }
const loseContext = vi.fn()

/** An OffscreenCanvas whose WebGL2 context reports these limits. */
const glCanvas = (texture: number, renderbuffer: number) =>
  class {
    getContext() {
      return {
        MAX_TEXTURE_SIZE: "t",
        MAX_RENDERBUFFER_SIZE: "r",
        getParameter: (p: string) => (p === "t" ? texture : renderbuffer),
        getExtension: () => ({ loseContext })
      }
    }
  }

afterEach(() => vi.unstubAllGlobals())

describe("detectExportCapabilities", () => {
  it("reports both GPU backends with their limits and releases the probe context", async () => {
    vi.stubGlobal("navigator", {
      deviceMemory: 8,
      hardwareConcurrency: 12,
      gpu: { requestAdapter: async () => ({ limits: { maxTextureDimension2D: 16384, maxBufferSize: 1 << 30 } }) }
    })
    vi.stubGlobal("OffscreenCanvas", glCanvas(8192, 4096))
    const caps = await detectExportCapabilities(hints)
    expect(caps).toMatchObject({
      ...hints,
      deviceMemoryGB: 8,
      hardwareConcurrency: 12,
      workerWebgl2: true,
      webgl2: { maxTextureSize: 8192, maxRenderbufferSize: 4096 }
    })
    expect(caps.webgpu!.maxTextureDimension2D).toBeGreaterThanOrEqual(8192)
    expect(loseContext).toHaveBeenCalled()
  })

  it("reports a backend as missing when its probe throws or finds nothing", async () => {
    vi.stubGlobal("navigator", { gpu: { requestAdapter: async () => Promise.reject(new Error("x")) } })
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext(): never {
          throw new Error("x")
        }
      }
    )
    expect(await detectExportCapabilities(hints)).toMatchObject({
      webgpu: null,
      webgl2: null,
      workerWebgl2: false
    })
    vi.stubGlobal("navigator", { gpu: { requestAdapter: async () => null } })
    vi.stubGlobal("OffscreenCanvas", undefined)
    expect(await detectExportCapabilities(hints)).toMatchObject({ webgpu: null, webgl2: null })
  })
})

describe("backendsFor", () => {
  it("drops WebGPU only when WebGL2 is forced", () => {
    const profile = { backends: ["webgpu", "webgl2", "cpu"] } as ExportProfile
    expect(backendsFor(profile, "webgl2")).toEqual(["webgl2", "cpu"])
    expect(backendsFor(profile, "auto")).toEqual(["webgpu", "webgl2", "cpu"])
    expect(backendsFor(profile, "webgpu")).toEqual(["webgpu", "webgl2", "cpu"])
  })
})
