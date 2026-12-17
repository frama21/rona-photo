/**
 * The WebGL2 renderer against a recording context: which passes a frame draws, what each reads and writes, the uniforms
 * it feeds them, and what is released. Its cache policy is in unit-test/services/webgl-renderer-cache.test.ts.
 */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { createDefaultEditSettings } from "../../../entities/edit-settings/helpers/defaults.helpers"
import { createMask } from "../../../entities/masks/services/factory.service"
import type { Mask } from "../../../entities/masks/types/masks.types"
import { fakeGl, type GlDraw } from "../../../../test/render-fake-gl"
import { FakeCanvas, FakeImageData, stubCanvas } from "../../../../test/render-fake-canvas"
import {
  FRAG_ADJUST,
  FRAG_BLUR,
  FRAG_COPY,
  FRAG_COVERAGE,
  FRAG_FINISH,
  FRAG_GEOMETRY,
  FRAG_MASK
} from "../../constants/shaders.constants"
import { RonaRenderer } from "../../services/webgl-renderer.service"

const NAMES = new Map([
  [FRAG_GEOMETRY, "geometry"],
  [FRAG_ADJUST, "adjust"],
  [FRAG_COVERAGE, "coverage"],
  [FRAG_MASK, "mask"],
  [FRAG_BLUR, "blur"],
  [FRAG_FINISH, "finish"],
  [FRAG_COPY, "copy"]
])
const names = (draws: GlDraw[]) => draws.map(d => NAMES.get(d.code))
const PLAIN = ["geometry", "adjust", "blur", "blur", "finish", "copy"]
const opts = { applyCrop: true }
const settings = createDefaultEditSettings()
const image = (w = 400, h = 200) => new FakeImageData(w, h) as unknown as ImageData
const MATCH = { curve: { contrast: 0.2, pivot: 0.4, white: 1 }, saturation: 0.1, sectors: [] }

const linearSource = () => ({
  kind: "linear" as const,
  width: 2,
  height: 1,
  data: new Uint16Array([0x3800, 0x3800, 0x3800, 0x3c00, 0, 0, 0, 0x3c00]),
  color: {
    asShotKelvin: 5000,
    asShotTint: 3,
    baselineExposure: 0.5,
    camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1] as const
  }
})

function setup(init?: Parameters<typeof fakeGl>[0]) {
  const gl = fakeGl(init)
  const r = new RonaRenderer(gl.canvas)
  return { gl, r }
}

/** A renderer holding a 400×200 photo. */
function withPhoto(init?: Parameters<typeof fakeGl>[0]) {
  const s = setup(init)
  s.r.setImage(image())
  const source = s.gl.textures.at(-1)!
  /** The draws of one render. */
  const draw = (...args: Parameters<RonaRenderer["render"]>) => {
    const before = s.gl.draws.length
    s.r.render(...args)
    return s.gl.draws.slice(before)
  }
  return { ...s, source, draw }
}

beforeEach(() => {
  stubCanvas()
})
afterEach(() => unstubAllGlobals())

describe("without WebGL2", () => {
  it("is unavailable and every call is a no-op", async () => {
    const canvas = { width: 10, height: 10, getContext: () => null } as unknown as HTMLCanvasElement
    const r = new RonaRenderer(canvas)
    r.setImage(image())
    r.setLUT({ size: 2, data: new Uint8Array(24) })
    r.setMaskBitmap("a", new FakeCanvas(2, 2) as unknown as OffscreenCanvas)
    r.render(settings, [], opts)
    r.dispose()
    expect(r.isAvailable).toBe(false)
    expect(r.hasMaskBitmap("a")).toBe(false)
    expect(r.supportsHighBitDepth()).toBe(false)
    expect(await r.snapshot()).toBeNull()
    expect(await r.sampleCleanOutput()).toBeNull()
    expect(await r.readFloatRGBA()).toBeNull()
  })
})

describe("uploads", () => {
  it("replaces the source texture and frees the old one", () => {
    const { gl, r, source } = withPhoto()
    r.setImage(image(10, 10))
    expect(source.deleted).toBe(1)
    expect(gl.textures.at(-1)!.upload![1]).toBe(gl.gl.RGBA8)
  })

  it("uploads a linear RAW as half floats when float targets exist", () => {
    const { gl, r } = setup()
    const linear = linearSource()
    r.setImage(linear)
    expect(gl.textures.at(-1)!.upload).toEqual([
      0,
      gl.gl.RGBA16F,
      2,
      1,
      0,
      gl.gl.RGBA,
      gl.gl.HALF_FLOAT,
      linear.data
    ])
    expect(r.supportsHighBitDepth()).toBe(true)
  })

  it("without float targets, uploads its 8-bit rendering and renders it again when the camera match changes", () => {
    const { gl, r } = setup({ float: false })
    r.setImage(linearSource())
    const tex = gl.textures.at(-1)!
    const pixels = () => [...(tex.upload!.at(-1) as FakeImageData).data]
    expect(tex.upload![1]).toBe(gl.gl.RGBA8)
    const neutral = pixels()
    expect(neutral[0]).toBeGreaterThan(0)

    r.render(settings, [], opts)
    expect(gl.draws.find(d => NAMES.get(d.code) === "adjust")!.uniforms.uInputLinear).toEqual([0])
    const matched = { ...settings, cameraProfile: { ...settings.cameraProfile, match: MATCH } }
    const before = gl.draws.length
    r.render(matched, [], opts)
    expect(pixels()).not.toEqual(neutral)
    expect(names(gl.draws.slice(before))).toEqual(PLAIN) // the new pixels invalidate the geometry cache
  })

  it("registers an AI mask flipped, replaces it, removes it", () => {
    const { gl, r } = setup()
    const bitmap = new FakeCanvas(4, 2).paint(() => [200, 200, 200, 255])
    r.setMaskBitmap("ai", bitmap as unknown as OffscreenCanvas)
    const tex = gl.textures.at(-1)!
    expect(tex.flipY).toBe(true)
    expect((tex.upload!.at(-1) as FakeCanvas).at(3, 1)).toEqual([200, 200, 200, 255])
    expect(r.hasMaskBitmap("ai")).toBe(true)
    r.setMaskBitmap("ai", bitmap as unknown as OffscreenCanvas)
    expect(tex.deleted).toBe(1)
    r.setMaskBitmap("ai", null)
    expect(gl.textures.at(-1)!.deleted).toBe(1)
    expect(r.hasMaskBitmap("ai")).toBe(false)
  })

  it("uploads a LUT with byte alignment and binds it only while the settings enable it", () => {
    const { gl, r, draw } = withPhoto()
    const data = new Uint8Array(3 * 8)
    r.setLUT({ size: 2, data })
    const lut = gl.textures.at(-1)!
    expect(lut.alignment).toBe(1)
    expect(lut.upload!.slice(1, 5)).toEqual([gl.gl.RGB8, 2, 2, 2])
    const enabled = { ...settings, lut: { ...settings.lut, enabled: true, intensity: 50 } }
    const adjust = (s: typeof settings) => draw(s, [], opts).find(d => NAMES.get(d.code) === "adjust")!
    const on = adjust(enabled)
    expect([on.uniforms.uLutEnabled, on.uniforms.uLutIntensity, on.units[2]]).toEqual([[1], [0.5], lut])
    const off = adjust(settings)
    expect([off.uniforms.uLutEnabled, off.units[2]]).toEqual([[0], null])
    r.setLUT({ size: 2, data })
    expect(lut.deleted).toBe(1)
    r.setLUT(null)
    expect(gl.textures.at(-1)!.deleted).toBe(1)
    expect(adjust(enabled).uniforms.uLutEnabled).toEqual([0])
  })
})

describe("a frame", () => {
  it("chains geometry, adjust, blur and finish through its targets, then blits to the canvas", () => {
    const { source, draw } = withPhoto()
    const draws = draw(settings, [], { ...opts, grainSeed: 7 })
    expect(names(draws)).toEqual(PLAIN)
    const [geometry, adjust, blurH, blurV, finish, copy] = draws
    expect(geometry.units[0]).toBe(source)
    expect(adjust.units[0]).toBe(geometry.target)
    expect(blurH.units[0]).toBe(adjust.target)
    expect(blurH.viewport).toEqual([0, 0, 50, 25])
    expect(blurH.uniforms.uDirection).toEqual([1 / 50, 0])
    expect(blurV.units[0]).toBe(blurH.target)
    expect(finish.units.slice(0, 2)).toEqual([adjust.target, blurV.target])
    expect(finish.uniforms.uGrainSeed).toEqual([7])
    expect(finish.uniforms.uTexel).toEqual([1 / 100, 1 / 50])
    expect(copy.units[0]).toBe(finish.target)
    expect([copy.target, copy.viewport]).toEqual([null, [0, 0, 100, 50]])
  })

  it("draws nothing without a photo or into an empty canvas", () => {
    const { gl, r } = setup()
    r.render(settings, [], opts)
    r.setImage(image())
    gl.canvas.height = 0
    r.render(settings, [], opts)
    expect(gl.draws).toEqual([])
  })

  it("shows a display-referred original straight from geometry", () => {
    const { draw } = withPhoto()
    const draws = draw(settings, [], { ...opts, showOriginal: true })
    expect(names(draws)).toEqual(["geometry", "copy"])
    expect(draws[1].units[0]).toBe(draws[0].target)
  })

  it("shows a linear RAW's original as its as-shot rendering", () => {
    const { r, draw } = withPhoto()
    r.setImage(linearSource())
    const draws = draw({ ...settings, contrast: 40 }, [], { ...opts, showOriginal: true })
    expect(names(draws)).toEqual(["geometry", "adjust", "copy"])
    expect(draws[1].uniforms.uInputLinear).toEqual([1])
    expect(draws[1].uniforms.uPv2Contrast).toEqual([0])
    expect(draws[2].units[0]).toBe(draws[1].target)
  })
})

describe("masks", () => {
  const linear = createMask("linear", [], "m1")
  const radial = { ...createMask("radial", [], "m2"), groupId: "m1", combineMode: "intersect" as const, angle: 90 }

  it("folds a group's shapes into coverage and applies the base adjustments through it", () => {
    const { draw } = withPhoto()
    const base = { ...linear, adjustments: { ...linear.adjustments, exposure: 1.5, contrast: 20 } }
    const draws = draw(settings, [base, radial as Mask], opts)
    expect(names(draws)).toEqual([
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
    const [, adjust, first, second, apply, blur] = draws
    expect([first.uniforms.uMaskKind, first.uniforms.uCombineMode]).toEqual([[1], [0]])
    expect(first.uniforms.uLinear).toEqual([0.5, 0.85, 0.5, 0.4]) // y flipped for GL
    expect([second.uniforms.uMaskKind, second.uniforms.uCombineMode]).toEqual([[2], [3]])
    expect(second.uniforms.uRadialParams![0]).toBeCloseTo(-Math.PI / 2)
    expect(second.units[0]).toBe(first.target)
    expect(apply.units.slice(0, 2)).toEqual([adjust.target, second.target])
    expect([apply.uniforms.uExposure, apply.uniforms.uContrast, apply.uniforms.uShowOverlay]).toEqual([
      [1.5],
      [0.2],
      [0]
    ])
    expect(blur.units[0]).toBe(apply.target)
  })

  it("skips a disabled group and an AI mask whose bitmap has not arrived", () => {
    const { draw } = withPhoto()
    const ai = { ...linear, id: "ai", kind: "ai-subject" } as unknown as Mask
    const draws = draw(settings, [{ ...linear, enabled: false }, ai], { ...opts, maskOverlayId: "ai" })
    expect(names(draws)).toEqual(PLAIN)
  })

  it("renders an AI mask from its registered texture", () => {
    const { gl, r, draw } = withPhoto()
    const ai = { ...linear, id: "ai", kind: "ai-subject" } as unknown as Mask
    r.setMaskBitmap("ai", new FakeCanvas(8, 4) as unknown as OffscreenCanvas)
    const tex = gl.textures.at(-1)!
    const coverage = draw(settings, [ai], { ...opts, maskOverlayId: "ai" }).find(d => d.code === FRAG_COVERAGE)!
    expect([coverage.uniforms.uMaskKind, coverage.units[1]]).toEqual([[0], tex])
  })

  it("rasterises a brush into one texture and uploads it again only when the strokes change", () => {
    const { draw } = withPhoto()
    const stroke = { points: [{ x: 0.5, y: 0.5 }], size: 0.1, feather: 0, flow: 100, erase: false }
    const brush = { ...createMask("brush", [], "b"), strokes: [stroke] } as Mask & { kind: "brush" }
    const tex = draw(settings, [brush], opts).find(d => d.code === FRAG_COVERAGE)!.units[1]!
    const raster = tex.upload!.at(-1) as FakeCanvas
    expect([raster.width, raster.height, tex.flipY]).toEqual([1024, 512, true])
    const again = draw(settings, [{ ...brush, density: 50 }], opts).find(d => d.code === FRAG_COVERAGE)!
    expect([again.units[1], tex.upload!.at(-1)]).toEqual([tex, raster])
    const changed = draw(settings, [{ ...brush, strokes: [stroke, stroke] }], opts)
    expect(changed.find(d => d.code === FRAG_COVERAGE)!.units[1]).toBe(tex)
    expect(tex.upload!.at(-1)).not.toBe(raster)
  })

  it("tints the canvas for the selected mask while the clean image stays untinted", async () => {
    const { gl, r, draw } = withPhoto()
    const draws = draw(settings, [linear], { ...opts, maskOverlayId: "m1" })
    const tint = draws.at(-1)!
    const finish = draws.find(d => d.code === FRAG_FINISH)!
    expect([tint.code, tint.target, tint.uniforms.uShowOverlay]).toEqual([FRAG_MASK, null, [1]])
    expect(tint.units[0]).toBe(finish.target)
    const before = gl.draws.length
    await r.sampleCleanOutput()
    expect(gl.draws[before].units[0]).toBe(finish.target)
  })
})

describe("readbacks", () => {
  it("has nothing before the first frame", async () => {
    const { r } = withPhoto()
    expect(await r.sampleCleanOutput()).toBeNull()
    expect(await r.readFloatRGBA()).toBeNull()
  })

  it("samples the clean frame downscaled into one reused RGBA8 target", async () => {
    const { gl, r, draw } = withPhoto()
    draw(settings, [], opts)
    gl.read = out => (out as Uint8ClampedArray).fill(9)
    const out = (await r.sampleCleanOutput(10))!
    expect([out.width, out.height, out.data[0]]).toEqual([10, 5, 9])
    const target = gl.draws.at(-1)!.target!
    expect(gl.syncsDeleted).toBe(1)
    await r.sampleCleanOutput(10)
    expect(gl.draws.at(-1)!.target).toBe(target)
    await r.sampleCleanOutput(20)
    expect(target.deleted).toBe(1)
    expect(gl.draws.at(-1)!.viewport).toEqual([0, 0, 20, 10])
  })

  it("resolves null when the renderer was disposed or the context lost during the read", async () => {
    const { gl, r, draw } = withPhoto()
    draw(settings, [], opts)
    gl.lost = true
    expect(await r.sampleCleanOutput(10)).toBeNull()
  })

  it.each([
    ["FLOAT", (out: ArrayBufferView) => ((out as Float32Array)[0] = 1.5), 1.5],
    ["HALF_FLOAT", (out: ArrayBufferView) => ((out as Uint16Array)[0] = 0x4000), 2]
  ])("reads the full-size frame as floats when the driver offers %s", async (type, fill, expected) => {
    const { gl, r, draw } = withPhoto()
    draw(settings, [], opts)
    gl.readType = gl.gl[type as "FLOAT"]
    gl.read = fill
    const out = (await r.readFloatRGBA())!
    expect([out.width, out.height, out.data.length, out.data[0]]).toEqual([100, 50, 20000, expected])
  })

  it("gives up on a float readback the driver cannot do, or that raises a GL error", async () => {
    const { gl, r, draw } = withPhoto()
    draw(settings, [], opts)
    gl.readType = gl.gl.UNSIGNED_BYTE
    expect(await r.readFloatRGBA()).toBeNull()
    expect(gl.readCalls).toEqual([])
    gl.readType = gl.gl.FLOAT
    gl.error = 1282
    expect(await r.readFloatRGBA()).toBeNull()
  })

  it("has no float readback without float targets", async () => {
    const { r, draw } = withPhoto({ float: false })
    draw(settings, [], opts)
    expect(await r.readFloatRGBA()).toBeNull()
  })

  it("snapshots the canvas", async () => {
    stubGlobal("createImageBitmap", async (from: unknown) => ({ from }))
    const { gl, r } = withPhoto()
    expect<unknown>(await r.snapshot()).toEqual({ from: gl.canvas })
  })
})

it("dispose deletes every texture, framebuffer and program, and the renderer goes quiet", async () => {
  const { gl, r, draw } = withPhoto()
  r.setLUT({ size: 2, data: new Uint8Array(24) })
  r.setMaskBitmap("ai", new FakeCanvas(2, 2) as unknown as OffscreenCanvas)
  draw(settings, [createMask("linear", [], "l"), createMask("brush", [], "b")], opts)
  await r.sampleCleanOutput(10)
  r.dispose()
  expect(gl.textures.filter(t => t.deleted === 0)).toEqual([])
  expect(gl.framebuffers.filter(f => f.deleted === 0)).toEqual([])
  expect(gl.programs.filter(p => p.deleted !== 1)).toEqual([])
  expect(r.isAvailable).toBe(false)
  expect(draw(settings, [], opts)).toEqual([])
})

describe("shader failures", () => {
  it("throws with the info log and frees the shader that did not compile", () => {
    const { gl, draw } = withPhoto()
    gl.compiles = false
    expect(() => draw(settings, [], opts)).toThrow('Shader "geometry" compile error: syntax error at line 3')
    expect(gl.deletedShaders).toBe(1)
  })

  it("throws with the info log when a program does not link", () => {
    const { gl, draw } = withPhoto()
    gl.links = false
    expect(() => draw(settings, [], opts)).toThrow('Program "geometry" link error: varying mismatch')
  })
})
