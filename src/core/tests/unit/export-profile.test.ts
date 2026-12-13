import { describe, expect, it } from "vitest"
import { resolveExportProfile } from "@/core/export/helpers/export-profile.helpers"
import { estimateExportMemory, preflightExport } from "@/core/export/helpers/preflight.helpers"
import { CONSTRAINED_BUDGET, MIN_BAND, MIN_TILE } from "@/core/export/constants/export-profile.constants"
import type { ExportCapabilities, PreflightInput } from "@/core/export/types/export-profile.types"

const IPHONE: ExportCapabilities = {
  isIOS: true,
  coarsePointer: true,
  hardwareConcurrency: 6,
  webgl2: { maxTextureSize: 16384, maxRenderbufferSize: 16384 },
  workerWebgl2: true,
  webgpu: null
}
const LOW_ANDROID: ExportCapabilities = {
  deviceMemoryGB: 2,
  hardwareConcurrency: 4,
  coarsePointer: true,
  webgl2: { maxTextureSize: 4096, maxRenderbufferSize: 4096 },
  workerWebgl2: true,
  webgpu: null
}
const MID_TABLET: ExportCapabilities = {
  deviceMemoryGB: 4,
  hardwareConcurrency: 8,
  coarsePointer: true,
  webgl2: { maxTextureSize: 8192, maxRenderbufferSize: 8192 },
  workerWebgl2: true,
  webgpu: { maxTextureDimension2D: 8192, maxBufferSize: 1 << 30 }
}
const DESKTOP: ExportCapabilities = {
  deviceMemoryGB: 16,
  hardwareConcurrency: 12,
  coarsePointer: false,
  webgl2: { maxTextureSize: 16384, maxRenderbufferSize: 16384 },
  workerWebgl2: true,
  webgpu: { maxTextureDimension2D: 16384, maxBufferSize: 1 << 32 }
}

/** The verified crash case: IMG_7572.DNG, 8064×6048 half-float RAW, exported at full size. */
const DNG_48MP: PreflightInput = {
  outputWidth: 8064,
  outputHeight: 6048,
  sourceWidth: 8064,
  sourceHeight: 6048,
  sourceBytesPerPixel: 8,
  bitDepth: 8,
  haloPx: 24,
  sourceScale: 1
}

describe("resolveExportProfile", () => {
  it("treats iPhone as constrained, capped to Safari's canvas area, WebGL2 then CPU", () => {
    const p = resolveExportProfile(IPHONE)
    expect(p).toMatchObject({ constrained: true, tileSize: 512, bandHeight: 128, maxBitDepth: 8, allowPng: false })
    expect(p.backends).toEqual(["webgl2", "cpu"])
    expect(p.maxTextureSize).toBe(4096)
    expect(p.maxCanvasArea).toBe(16_777_216)
  })

  it("treats a low-end Android as constrained", () => {
    const p = resolveExportProfile(LOW_ANDROID)
    expect(p.constrained).toBe(true)
    expect(p.memoryBudgetBytes).toBe(CONSTRAINED_BUDGET)
    expect(p.maxTextureSize).toBe(4096)
  })

  it("keeps a 4 GB tablet with WebGPU constrained but tries WebGPU first", () => {
    const p = resolveExportProfile(MID_TABLET)
    expect(p.constrained).toBe(true)
    expect(p.backends).toEqual(["webgpu", "webgl2", "cpu"])
  })

  it("gives desktops large tiles, 16-bit and PNG", () => {
    const p = resolveExportProfile(DESKTOP)
    expect(p).toMatchObject({
      constrained: false,
      tileSize: 2048,
      bandHeight: 256,
      maxBitDepth: 16,
      allowPng: true
    })
  })

  it("assumes constrained when memory is unknown, and CPU only without a worker GPU", () => {
    const p = resolveExportProfile({})
    expect(p.constrained).toBe(true)
    expect(p.backends).toEqual(["cpu"])
  })

  it("keeps PNG and 16-bit on a desktop browser that hides its memory (smaller tiles only)", () => {
    const p = resolveExportProfile({ ...DESKTOP, deviceMemoryGB: undefined })
    expect(p).toMatchObject({ constrained: true, tileSize: 512, allowPng: true, maxBitDepth: 16 })
  })

  it("never picks a tile the GPU cannot hold", () => {
    const p = resolveExportProfile({ ...DESKTOP, webgl2: { maxTextureSize: 2048, maxRenderbufferSize: 2048 } })
    expect(p.tileSize + 256).toBeLessThanOrEqual(2048)
  })
})

describe("preflight", () => {
  it("fits the 48.8 MP DNG in the constrained budget without shrinking", () => {
    const profile = resolveExportProfile(LOW_ANDROID)
    const r = preflightExport(DNG_48MP, profile)
    expect(r.ok).toBe(true)
    expect(r.estimate.total).toBeLessThanOrEqual(CONSTRAINED_BUDGET)
    if (r.ok) expect([r.tileSize, r.bandHeight]).toEqual([512, 128])
  })

  it("shrinks band, then tile, before giving up", () => {
    const profile = { ...resolveExportProfile(LOW_ANDROID), memoryBudgetBytes: 50 * 1024 * 1024 }
    const r = preflightExport(DNG_48MP, profile)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.bandHeight).toBe(MIN_BAND)
      expect(r.tileSize).toBeLessThan(512)
      expect(r.estimate.total).toBeLessThanOrEqual(50 * 1024 * 1024)
    }
  })

  it("fails with a reason instead of shrinking the output", () => {
    const profile = { ...resolveExportProfile(LOW_ANDROID), memoryBudgetBytes: 1024 * 1024 }
    const r = preflightExport(DNG_48MP, profile)
    expect(r).toMatchObject({ ok: false, reason: "memory" })
    expect(estimateExportMemory(DNG_48MP, MIN_TILE, MIN_BAND).total).toBeGreaterThan(1024 * 1024)
  })

  it("reports short storage", () => {
    const r = preflightExport({ ...DNG_48MP, availableStorageBytes: 10e6 }, resolveExportProfile(DESKTOP))
    expect(r).toMatchObject({ ok: false, reason: "storage" })
  })

  it("rejects a halo that cannot fit the texture limit", () => {
    const r = preflightExport({ ...DNG_48MP, haloPx: 2000 }, resolveExportProfile(LOW_ANDROID))
    expect(r).toMatchObject({ ok: false, reason: "texture" })
  })

  it("keeps a 16001 px panorama within budget (band is the only width-dependent term)", () => {
    const pano = { ...DNG_48MP, outputWidth: 16001, outputHeight: 3, sourceWidth: 16001, sourceHeight: 3 }
    expect(preflightExport(pano, resolveExportProfile(LOW_ANDROID)).ok).toBe(true)
  })
})
