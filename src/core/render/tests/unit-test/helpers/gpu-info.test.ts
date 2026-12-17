import { describe, it, expect, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { gpuInfo, isSoftwareRenderer } from "../../../helpers/gpu-info.helpers"

describe("isSoftwareRenderer", () => {
  it("recognises CPU rasterisers", () => {
    expect(
      isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)")
    ).toBe(true)
    expect(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)")).toBe(true)
    expect(isSoftwareRenderer("Microsoft Basic Render Driver")).toBe(true)
  })
  it("does not flag real GPUs, or an unknown renderer", () => {
    expect(isSoftwareRenderer("Adreno (TM) 610")).toBe(false)
    expect(isSoftwareRenderer("ANGLE (Apple, Apple M2, OpenGL 4.1)")).toBe(false)
    expect(isSoftwareRenderer("unknown")).toBe(false)
  })
})

describe("gpuInfo", () => {
  afterEach(() => unstubAllGlobals())
  /** An OffscreenCanvas whose WebGL2 context is whatever `context` says. */
  const canvasWith = (context: () => unknown) =>
    stubGlobal(
      "OffscreenCanvas",
      class {
        getContext = context
      }
    )

  it("reads the unmasked renderer and tells whether it is software", () => {
    const gl = {
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 7 }),
      getParameter: (p: number) => `GPU ${p} llvmpipe`
    }
    canvasWith(() => gl)
    expect(gpuInfo()).toEqual({ renderer: "GPU 7 llvmpipe", softwareGL: true })
  })

  it("says unknown when WebGL2 or its debug extension is missing", () => {
    canvasWith(() => null)
    expect(gpuInfo()).toEqual({ renderer: "unknown", softwareGL: false })
    canvasWith(() => ({ getExtension: () => null }))
    expect(gpuInfo()).toEqual({ renderer: "unknown", softwareGL: false })
  })

  it("says unknown when the canvas cannot be made at all", () => {
    canvasWith(() => {
      throw new Error("no webgl here")
    })
    expect(gpuInfo()).toEqual({ renderer: "unknown", softwareGL: false })
  })
})
