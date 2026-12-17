/**
 * The WebGPU renderer against a recording device: which passes a frame draws, what each reads and writes, what is cached
 * between frames, and what is released. Pixel results are the golden tests' job.
 */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { waitUntil } from "@/test/wait"
import { createDefaultEditSettings } from "../../../entities/edit-settings/helpers/defaults.helpers"
import { createMask } from "../../../entities/masks/services/factory.service"
import type { Mask } from "../../../entities/masks/types/masks.types"
import { fakeWebGPU, type GpuPass } from "../../../../test/render-fake-gpu"
import { FakeCanvas, FakeImageData, stubCanvas } from "../../../../test/render-fake-canvas"
import {
  MODULE_ADJUST,
  MODULE_BLUR,
  MODULE_COPY,
  MODULE_COVERAGE,
  MODULE_FINISH,
  MODULE_GEOMETRY,
  MODULE_MASK
} from "../../constants/webgpu-shaders.constants"
import { WebGPURenderer } from "../../services/webgpu-renderer.service"

const NAMES = new Map([
  [MODULE_GEOMETRY, "geometry"],
  [MODULE_ADJUST, "adjust"],
  [MODULE_COVERAGE, "coverage"],
  [MODULE_MASK, "mask"],
  [MODULE_BLUR, "blur"],
  [MODULE_FINISH, "finish"],
  [MODULE_COPY, "copy"]
])
const names = (passes: GpuPass[]) => passes.map(p => NAMES.get(p.code))
const PLAIN = ["geometry", "adjust", "blur", "blur", "finish", "copy"]
const opts = { applyCrop: true }
const settings = createDefaultEditSettings()

async function setup(init?: Parameters<typeof fakeWebGPU>[0]) {
  const gpu = fakeWebGPU(init)
  const r = new WebGPURenderer(gpu.canvas)
  await r.ready()
  return { gpu, r }
}

/** A ready renderer holding a 400×200 photo. */
async function withPhoto() {
  const s = await setup()
  s.r.setImage(new FakeImageData(400, 200) as unknown as ImageData)
  const source = s.gpu.textures.at(-1)!
  /** The passes one render draws. */
  const draw = (...args: Parameters<WebGPURenderer["render"]>) => {
    const before = s.gpu.passes.length
    s.r.render(...args)
    return s.gpu.passes.slice(before)
  }
  return { ...s, source, draw }
}

const linearSource = () => ({
  kind: "linear" as const,
  width: 2,
  height: 1,
  data: new Uint16Array(8),
  color: {
    asShotKelvin: 5000,
    asShotTint: 3,
    baselineExposure: 0.5,
    camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1] as const
  }
})

beforeEach(() => {
  stubCanvas()
})
afterEach(() => unstubAllGlobals())

describe("device setup", () => {
  it("asks for the adapter's limits, configures an opaque canvas and becomes available once", async () => {
    const { gpu, r } = await setup()
    await r.ready()
    expect(r.isAvailable).toBe(true)
    expect(r.backend).toBe("webgpu")
    expect(r.supportsHighBitDepth()).toBe(true)
    expect(gpu.gpu.requestAdapter).toHaveBeenCalledTimes(1)
    expect(gpu.requiredLimits).toEqual({ maxBufferSize: 1024, maxTextureDimension2D: 16384 })
    expect(gpu.configures).toMatchObject([{ format: "bgra8unorm", alphaMode: "opaque" }])
  })

  it.each([
    ["there is no adapter", { adapter: false }],
    ["the device request fails", { deviceError: true }]
  ])("stays unavailable and ignores uploads when %s", async (_why, init) => {
    const { gpu, r } = await setup(init)
    r.setImage(new FakeImageData(2, 2) as unknown as ImageData)
    r.setLUT({ size: 2, data: new Uint8Array(24) })
    r.setMaskBitmap("a", new FakeCanvas(2, 2) as unknown as OffscreenCanvas)
    r.render(settings, [], opts)
    expect(r.isAvailable).toBe(false)
    expect(r.hasMaskBitmap("a")).toBe(false)
    expect(gpu.textures).toEqual([])
    expect(gpu.passes).toEqual([])
  })

  it("stays unavailable in a browser without WebGPU", async () => {
    const gpu = fakeWebGPU()
    stubGlobal("navigator", {})
    const r = new WebGPURenderer(gpu.canvas)
    await r.ready()
    expect(r.isAvailable).toBe(false)
  })

  it("draws nothing without a canvas context, without a photo, or into an empty canvas", async () => {
    const noContext = await setup({ context: false })
    noContext.r.setImage(new FakeImageData(2, 2) as unknown as ImageData)
    noContext.r.render(settings, [], opts)
    expect(noContext.gpu.passes).toEqual([])

    const { gpu, r } = await setup()
    r.render(settings, [], opts)
    r.setImage(new FakeImageData(2, 2) as unknown as ImageData)
    gpu.canvas.width = 0
    r.render(settings, [], opts)
    expect(gpu.passes).toEqual([])
    expect(gpu.submits).toBe(0)
  })

  it("stops reporting itself available when the device is lost", async () => {
    const { gpu, r } = await setup()
    gpu.lose()
    await waitUntil(() => expect(r.isAvailable).toBe(false))
    expect(r.supportsHighBitDepth()).toBe(false)
  })
})

describe("source and LUT uploads", () => {
  it("uploads ImageData directly, a bitmap through the external copy, and a linear RAW as half floats", async () => {
    const { gpu, r } = await setup()
    const img = new FakeImageData(3, 2)
    r.setImage(img as unknown as ImageData)
    const first = gpu.textures.at(-1)!
    expect(first.desc).toMatchObject({ size: [3, 2], format: "rgba8unorm" })
    expect([first.data, first.layout]).toEqual([img.data, { bytesPerRow: 12 }])

    const bitmap = new FakeCanvas(4, 2)
    r.setImage(bitmap as unknown as ImageBitmap)
    expect(first.destroyed).toBe(1)
    expect(gpu.textures.at(-1)!.external).toBe(bitmap)

    const linear = linearSource()
    r.setImage(linear as never)
    const raw = gpu.textures.at(-1)!
    expect(raw.desc.format).toBe("rgba16float")
    expect([raw.data, raw.layout]).toEqual([linear.data, { bytesPerRow: 16 }])
  })

  it("expands a LUT to RGBA and binds it only while the settings enable it", async () => {
    const { gpu, r, draw } = await withPhoto()
    r.setLUT({ size: 2, data: Uint8Array.from({ length: 24 }, (_, i) => i) })
    const lut = gpu.textures.at(-1)!
    expect(lut.desc).toMatchObject({ size: [2, 2, 2], dimension: "3d" })
    expect([...(lut.data as Uint8Array).slice(0, 8)]).toEqual([0, 1, 2, 255, 3, 4, 5, 255])

    const enabled = { ...settings, lut: { ...settings.lut, enabled: true } }
    const lutBound = (s: typeof settings) => draw(s, [], opts).find(p => p.code === MODULE_ADJUST)!.inputs[1]
    expect(lutBound(enabled)).toMatchObject({ tex: lut, dimension: "3d" })
    expect(lutBound(settings).tex).not.toBe(lut)

    r.setLUT(null)
    expect(lut.destroyed).toBe(1)
    const dummy = lutBound(enabled).tex
    expect(dummy.desc.size).toEqual([1, 1, 1])
  })

  it("replaces an earlier LUT and destroys it", async () => {
    const { gpu, r } = await setup()
    r.setLUT({ size: 2, data: new Uint8Array(24) })
    const first = gpu.textures.at(-1)!
    r.setLUT({ size: 2, data: new Uint8Array(24) })
    expect(first.destroyed).toBe(1)
    expect(gpu.textures.at(-1)!.destroyed).toBe(0)
  })
})

describe("a frame", () => {
  it("runs geometry, adjust, a two-step blur and finish, then copies to the canvas", async () => {
    const { gpu, source, draw } = await withPhoto()
    const passes = draw(settings, [], { ...opts, grainSeed: 7 })
    expect(names(passes)).toEqual(PLAIN)
    const [geometry, adjust, blurH, blurV, finish, copy] = passes
    expect(geometry.inputs[0].tex).toBe(source)
    expect(adjust.inputs[0].tex).toBe(geometry.target)
    expect(blurH.inputs[0].tex).toBe(adjust.target)
    expect(blurH.target.desc.size).toEqual([50, 25])
    expect(blurH.uniforms[0]).toBeCloseTo(1 / 50)
    expect(blurV.inputs[0].tex).toBe(blurH.target)
    expect(blurV.uniforms[1]).toBeCloseTo(1 / 25)
    expect(finish.inputs.map(i => i.tex)).toEqual([adjust.target, blurV.target])
    expect(finish.uniforms[19]).toBe(7) // grain seed
    expect(copy.inputs[0].tex).toBe(finish.target)
    expect(copy.target).toBe(gpu.canvasTexture)
    expect(copy.format).toBe("bgra8unorm")
    expect(passes.every(p => p.vertices === 4 && p.ended)).toBe(true)
    expect(gpu.submits).toBe(1)
  })

  it("reuses geometry until its inputs or the source change, and compiles each pipeline once", async () => {
    const { gpu, r, draw } = await withPhoto()
    draw(settings, [], opts)
    const { modules, pipelines } = gpu
    expect(names(draw({ ...settings, exposure: 1 }, [], opts))).toEqual(PLAIN.slice(1))
    expect([gpu.modules, gpu.pipelines]).toEqual([modules, pipelines])
    const rotated = { ...settings, geometry: { ...settings.geometry, rotate: 2 } }
    expect(names(draw(rotated, [], opts))).toEqual(PLAIN)
    r.setImage(new FakeImageData(400, 200) as unknown as ImageData)
    expect(names(draw(rotated, [], opts))).toEqual(PLAIN)
  })

  it("configures the canvas again only when its size changes", async () => {
    const { gpu, draw } = await withPhoto()
    draw(settings, [], opts)
    draw(settings, [], opts)
    expect(gpu.configures).toHaveLength(2) // init + first size
    gpu.canvas.width = 80
    draw(settings, [], opts)
    expect(gpu.configures).toHaveLength(3)
  })

  it("keeps the targets of two canvas sizes and destroys the least recently used one for a third", async () => {
    const { gpu, draw } = await withPhoto()
    const sized = (width: number) => {
      gpu.canvas.width = width
      const before = gpu.textures.length
      draw(settings, [], opts)
      return gpu.textures.slice(before)
    }
    const first = sized(100)
    const second = sized(60)
    expect(first).toHaveLength(7)
    expect(sized(100)).toEqual([])
    sized(30)
    expect(second.every(t => t.destroyed === 1)).toBe(true)
    expect(first.every(t => t.destroyed === 0)).toBe(true)
  })

  it("shows a display-referred original straight from geometry", async () => {
    const { gpu, draw } = await withPhoto()
    const passes = draw(settings, [], { ...opts, showOriginal: true })
    expect(names(passes)).toEqual(["geometry", "copy"])
    expect(passes[1].inputs[0].tex).toBe(passes[0].target)
    expect(gpu.submits).toBe(1)
  })

  it("shows a linear RAW's original as its as-shot rendering, not the edited one", async () => {
    const { r, draw } = await withPhoto()
    r.setImage(linearSource() as never)
    const passes = draw({ ...settings, exposure: 2 }, [], { ...opts, showOriginal: true })
    expect(names(passes)).toEqual(["geometry", "adjust", "copy"])
    expect(passes[1].uniforms[3]).toBeCloseTo(0.5) // baseline exposure only
    expect(passes[2].inputs[0].tex).toBe(passes[1].target)
  })
})

describe("masks", () => {
  const linear = createMask("linear", [], "m1")
  const radial = { ...createMask("radial", [], "m2"), groupId: "m1", combineMode: "subtract" as const }

  it("folds a group into one coverage and applies it to the adjusted image", async () => {
    const { draw } = await withPhoto()
    const passes = draw(settings, [linear, radial as Mask], opts)
    expect(names(passes)).toEqual([
      "geometry",
      "adjust",
      "coverage",
      "coverage",
      "mask",
      "blur",
      "blur",
      "finish",
      "copy"
    ])
    const [, adjust, base, component, apply, blur] = passes
    expect(base.uniforms[3]).toBe(0) // "new"
    expect(component.uniforms[3]).toBe(2) // subtract
    expect(component.inputs[0].tex).toBe(base.target)
    expect(component.target.desc.format).toBe("r16float")
    expect(apply.inputs.map(i => i.tex)).toEqual([adjust.target, component.target])
    expect(blur.inputs[0].tex).toBe(apply.target)
  })

  it("reuses a group's coverage while only its adjustments change", async () => {
    const { draw } = await withPhoto()
    const first = draw(settings, [linear], opts).find(p => p.code === MODULE_COVERAGE)!
    const brighter = { ...linear, adjustments: { ...linear.adjustments, exposure: 1 } }
    const second = draw(settings, [brighter], opts)
    expect(names(second)).not.toContain("coverage")
    const apply = second.find(p => p.code === MODULE_MASK)!
    expect(apply.inputs[1].tex).toBe(first.target)
    expect(apply.uniforms[14]).toBe(1)
  })

  it("destroys the cached coverage with its size's targets", async () => {
    const { gpu, draw } = await withPhoto()
    const coverage = draw(settings, [linear], opts).find(p => p.code === MODULE_COVERAGE)!.target
    for (const width of [60, 30]) {
      gpu.canvas.width = width
      draw(settings, [], opts)
    }
    expect(coverage.destroyed).toBe(1)
  })

  it("skips a disabled group and an AI mask whose bitmap has not arrived", async () => {
    const { draw } = await withPhoto()
    const ai = { ...linear, id: "ai", kind: "ai-subject" } as unknown as Mask
    const passes = draw(settings, [{ ...linear, enabled: false }, ai], { ...opts, maskOverlayId: "ai" })
    expect(names(passes)).not.toContain("coverage")
    expect(names(passes)).not.toContain("mask")
    expect(names(passes).at(-1)).toBe("copy")
  })

  it("renders an AI mask from its bitmap, rebuilds it on a new upload and frees each texture", async () => {
    const { gpu, r, draw } = await withPhoto()
    const ai = { ...linear, id: "ai", kind: "ai-subject" } as unknown as Mask
    const bitmap = new FakeCanvas(8, 4)
    r.setMaskBitmap("ai", bitmap as unknown as OffscreenCanvas)
    const tex = gpu.textures.at(-1)!
    expect(tex.external).toBe(bitmap)
    expect(r.hasMaskBitmap("ai")).toBe(true)
    expect(draw(settings, [ai], opts).find(p => p.code === MODULE_COVERAGE)!.inputs[1].tex).toBe(tex)

    r.setMaskBitmap("ai", new FakeCanvas(8, 4) as unknown as OffscreenCanvas)
    expect(tex.destroyed).toBe(1)
    const next = gpu.textures.at(-1)!
    expect(draw(settings, [ai], opts).find(p => p.code === MODULE_COVERAGE)!.inputs[1].tex).toBe(next)

    r.setMaskBitmap("ai", null)
    expect(next.destroyed).toBe(1)
    expect(r.hasMaskBitmap("ai")).toBe(false)
  })

  it("rasterises a brush mask once per stroke change and destroys the outdated texture", async () => {
    const { draw } = await withPhoto()
    const stroke = { points: [{ x: 0.5, y: 0.5 }], size: 0.1, feather: 0, flow: 100, erase: false }
    const brush = { ...createMask("brush", [], "b"), strokes: [stroke] } as Mask & { kind: "brush" }
    const rasterOf = (mask: Mask) =>
      draw(settings, [mask], opts).find(p => p.code === MODULE_COVERAGE)?.inputs[1].tex
    const first = rasterOf(brush)!
    expect(first.desc.size).toEqual([1024, 512])
    expect((first.external as FakeCanvas).at(512, 256)[0]).toBe(255)
    // A changed shape re-draws the coverage from the cached raster.
    expect(rasterOf({ ...brush, density: 50 })).toBe(first)
    const second = rasterOf({ ...brush, strokes: [stroke, stroke] })!
    expect(second).not.toBe(first)
    expect(first.destroyed).toBe(1)
  })

  it.each([
    ["the base", "m1"],
    ["a component", "m2"]
  ])("tints the whole group when %s is selected, without touching the clean image", async (_which, id) => {
    const { gpu, r, draw } = await withPhoto()
    const passes = draw(settings, [linear, radial as Mask], { ...opts, maskOverlayId: id })
    const tint = passes.at(-1)!
    const finish = passes.find(p => p.code === MODULE_FINISH)!
    expect(tint.code).toBe(MODULE_MASK)
    expect(tint.target).toBe(gpu.canvasTexture)
    expect(tint.uniforms[3]).toBe(1)
    expect(tint.inputs[0].tex).toBe(finish.target)
    const copied = gpu.passes.length
    await r.sampleCleanOutput()
    expect(gpu.passes[copied].inputs[0].tex).toBe(finish.target)
  })
})

describe("readbacks", () => {
  beforeEach(() => stubGlobal("createImageBitmap", async (img: unknown) => ({ from: img })))

  it("has nothing before the first frame", async () => {
    const { r } = await withPhoto()
    expect(await r.sampleCleanOutput()).toBeNull()
    expect(await r.readFloatRGBA()).toBeNull()
    expect(await r.snapshot()).toBeNull()
  })

  it("samples the clean frame downscaled, strips the row padding and frees the read buffer", async () => {
    const { gpu, r, draw } = await withPhoto()
    draw(settings, [], opts)
    gpu.readback = (bytes, _tex, bytesPerRow) =>
      bytes.forEach((_, i) => (bytes[i] = Math.floor(i / bytesPerRow) + 1))
    const out = (await r.sampleCleanOutput(10))!
    expect([out.width, out.height]).toEqual([10, 5])
    expect([out.data[0], out.data[40], out.data.at(-1)]).toEqual([1, 2, 5])
    const read = gpu.buffers.at(-1)!
    expect([read.size, read.unmapped, read.destroyed]).toEqual([256 * 5, 1, 1])
  })

  it("keeps one histogram target per sample size", async () => {
    const { gpu, r, draw } = await withPhoto()
    draw(settings, [], opts)
    await r.sampleCleanOutput(10)
    const target = gpu.passes.at(-1)!.target
    await r.sampleCleanOutput(10)
    expect(gpu.passes.at(-1)!.target).toBe(target)
    await r.sampleCleanOutput(20)
    expect(target.destroyed).toBe(1)
    expect(gpu.passes.at(-1)!.target.desc.size).toEqual([20, 10])
  })

  it("reads the float frame bottom-up", async () => {
    const { gpu, r, draw } = await withPhoto()
    gpu.canvas.width = 2
    gpu.canvas.height = 2
    draw(settings, [], opts)
    gpu.readback = (bytes, _tex, bytesPerRow) => {
      const view = new DataView(bytes.buffer)
      view.setUint16(0, 0x3c00, true) // 1.0 in the first texture row
      view.setUint16(bytesPerRow, 0x4000, true) // 2.0 in the second
    }
    const out = (await r.readFloatRGBA())!
    expect([out.width, out.height, out.data.length]).toEqual([2, 2, 16])
    expect([out.data[0], out.data[8]]).toEqual([2, 1])
    expect(gpu.buffers.at(-1)!.destroyed).toBe(1)
  })

  it("makes a full-size bitmap of the clean frame", async () => {
    const { r, draw } = await withPhoto()
    draw(settings, [], opts)
    const snap = (await r.snapshot()) as unknown as { from: FakeImageData }
    expect([snap.from.width, snap.from.height]).toEqual([100, 50])
  })
})

it("dispose destroys every texture and the uniform buffer, then does nothing more", async () => {
  const { gpu, r, draw } = await withPhoto()
  r.setLUT({ size: 2, data: new Uint8Array(24) })
  r.setMaskBitmap("ai", new FakeCanvas(2, 2) as unknown as OffscreenCanvas)
  const brush = createMask("brush", [], "b")
  draw(settings, [createMask("linear", [], "l"), brush], opts)
  await r.sampleCleanOutput(10)
  r.dispose()
  expect(gpu.textures.filter(t => t.destroyed === 0)).toEqual([])
  expect(gpu.buffers[0].destroyed).toBe(1)
  expect(r.isAvailable).toBe(false)
  expect(r.hasMaskBitmap("ai")).toBe(false)
  expect(draw(settings, [], opts)).toEqual([])
  expect(await r.sampleCleanOutput()).toBeNull()
})
