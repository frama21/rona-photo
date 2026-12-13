import { describe, it, expect } from "vitest"
import { isSoftwareRenderer } from "@/core/render/helpers/gpu-info.helpers"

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
