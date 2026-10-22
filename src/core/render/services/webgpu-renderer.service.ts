/**
 * WebGPU implementation of the {@link Renderer} contract — a WGSL port of the
 * WebGL2 pipeline (webgl-renderer.ts). Same pass order:
 *   GEOMETRY → ADJUST → per-mask → BLUR(half-res H+V) → FINISH → present.
 *
 * Differences the port must handle vs WebGL2:
 *   - Device init is async (requestAdapter/requestDevice); `ready()` resolves
 *     once the device + context are up, and `isAvailable` gates use.
 *   - A render pipeline's colour-target format is fixed at creation, so passes
 *     that can target either an intermediate (rgba16float) or the canvas are
 *     compiled once per format and cached.
 *   - Every declared binding must be bound each draw, so a 1×1 dummy 2D/3D
 *     texture stands in when LUT/mask textures are absent.
 *   - Readbacks map a GPU buffer (async), matching the interface's promises.
 */

import { coverScale } from "../helpers/cover-scale.helper"
import { degToRad, clamp } from "@/core/helpers"
import { whiteBalanceGains, hslToRgb } from "@/core/color/helpers/conversions.helper"
import {
  COLOR_RANGES,
  createDefaultEditSettings,
  keepPhotoMatch,
  type EditSettings
} from "@/shared/entities/edit-settings"
import { groupMasks, combineModeOf, type Mask, type MaskGroup } from "@/shared/entities/masks"
import type { Renderer, RenderOptions } from "@/core/render/types/renderer.types"
import type { ParsedLUT } from "@/core/render/types/lut.types"
import { rasterizeBrushMask } from "../helpers/brush-raster.helper"
import {
  MODULE_GEOMETRY,
  MODULE_ADJUST,
  MODULE_MASK,
  MODULE_COVERAGE,
  MODULE_BLUR,
  MODULE_FINISH,
  MODULE_COPY
} from "../constants/webgpu-shaders.constant"
import type { GpuTarget } from "@/core/render/types/webgpu-renderer.types"
import type { LinearImage, RawColor } from "@/core/color/types/raw-color.types"
import { clearDisplayTone, isLinearImage, newAdjustUniformBlock } from "../helpers/pv2-input.helper"
import { createSourceTexture } from "../helpers/webgpu-source.helper"
import { webgpuRequiredLimits } from "../helpers/webgpu-limits.helper"
import { tileUniforms } from "@/core/render/helpers/tile-uniforms.helper"
import { finishUniforms } from "@/core/render/helpers/webgpu-finish-uniforms.helper"
import { F16, U8, UNIFORM_ALIGN } from "@/core/render/constants/webgpu-renderer.constant"
import { COMBINE_CODES } from "@/core/render/constants/webgl-renderer.constant"

/**
 * CombineMode → the MODULE_COVERAGE `uCombineMode` int.
 * @param mode - The combine mode.
 * @returns The shader's integer code.
 */
function combineCode(mode: string): number {
  return Object.hasOwn(COMBINE_CODES, mode) ? COMBINE_CODES[mode] : 0
}

/**
 * halfToFloat for reading back rgba16float export data.
 * @param h - The half-float bits.
 * @returns The float value.
 */
function halfToFloat(h: number): number {
  const sign = (h & 0x8000) >> 15
  const exponent = (h & 0x7c00) >> 10
  const fraction = h & 0x03ff
  let value: number
  if (exponent === 0) value = fraction / 1024 / 16384
  else if (exponent === 0x1f) value = fraction ? Number.NaN : Infinity
  else value = (1 + fraction / 1024) * Math.pow(2, exponent - 15)
  return sign ? -value : value
}

export class WebGPURenderer implements Renderer {
  readonly backend = "webgpu" as const
  private readonly canvas: HTMLCanvasElement | OffscreenCanvas
  private device: GPUDevice | null = null
  private context: GPUCanvasContext | null = null
  private canvasFormat: GPUTextureFormat = "bgra8unorm"
  /** The canvas size the context was last configured for. */
  private configuredSize = ""
  private sampler: GPUSampler | null = null
  private readyPromise: Promise<void> | null = null
  private available = false

  private sourceTex: GPUTexture | null = null
  /** Camera colour of a PV2 linear source (null: display-referred source). */
  private linearColor: RawColor | null = null
  private sourceW = 0
  private sourceH = 0
  /** Full-frame placement of the current render's target (`RenderOptions.tile`; identity for a normal render). */
  private tu = tileUniforms(null, 1, 1, false)
  private targets: GpuTarget[] = []
  private blurTargets: GpuTarget[] = []
  private coverageTargets: GpuTarget[] = []
  private histTarget: GpuTarget | null = null
  private lutTex: GPUTexture | null = null
  private lutEnabled = false
  private dummy2D: GPUTexture | null = null
  private dummy3D: GPUTexture | null = null
  private readonly brushTex = new Map<string, { tex: GPUTexture; version: string }>()
  private readonly aiMaskTex = new Map<string, GPUTexture>()

  private readonly pipelines = new Map<string, GPURenderPipeline>()
  private readonly modules = new Map<string, GPUShaderModule>()
  private uniformRing: GPUBuffer | null = null
  private ringOffset = 0
  private lastCleanTarget: GpuTarget | null = null

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    this.canvas = canvas
  }

  /**
   * Resolves once the device is set up (or failed to).
   * @returns The init promise.
   */
  ready(): Promise<void> {
    this.readyPromise ??= this.init()
    return this.readyPromise
  }

  get isAvailable(): boolean {
    return this.available
  }

  /** Requests the adapter and device, and configures the canvas; leaves the renderer unavailable on failure. */
  private async init(): Promise<void> {
    try {
      if (typeof navigator === "undefined" || !navigator.gpu) return
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) return
      const device = await adapter.requestDevice({ requiredLimits: webgpuRequiredLimits(adapter.limits) })
      this.device = device
      this.canvasFormat = navigator.gpu.getPreferredCanvasFormat()
      const ctx = this.canvas.getContext("webgpu") as GPUCanvasContext | null
      if (ctx) {
        // 'opaque' (not 'premultiplied'): a premultiplied WebGPU canvas reads back
        // as alpha-0 through drawImage/createImageBitmap, which would black out the
        // thumbnail + export paths that snapshot the offscreen canvas. Opaque forces
        // alpha to 1, so those readbacks work; out-of-frame padding shows black.
        ctx.configure({ device, format: this.canvasFormat, alphaMode: "opaque" })
        this.context = ctx
      }
      this.sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        addressModeU: "clamp-to-edge",
        addressModeV: "clamp-to-edge",
        addressModeW: "clamp-to-edge"
      })
      this.uniformRing = device.createBuffer({
        size: 64 * 1024,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
      })
      this.dummy2D = this.makeDummy2D()
      this.dummy3D = this.makeDummy3D()
      // A lost device must not keep reporting itself as available.
      device.lost.then(() => {
        this.available = false
      })
      this.available = true
    } catch {
      this.available = false
    }
  }

  // ---------------------------------------------------------------- helpers

  /**
   * A shader module, compiled once.
   * @param key - Cache key.
   * @param code - The WGSL source.
   * @returns The module.
   */
  private module(key: string, code: string): GPUShaderModule {
    let m = this.modules.get(key)
    if (!m) {
      m = this.device!.createShaderModule({ code })
      this.modules.set(key, m)
    }
    return m
  }

  /**
   * A render pipeline per shader and output format, created once.
   * @param key - Shader cache key.
   * @param code - The WGSL source.
   * @param format - The target texture format.
   * @returns The pipeline.
   */
  private pipeline(key: string, code: string, format: GPUTextureFormat): GPURenderPipeline {
    const cacheKey = `${key}:${format}`
    let p = this.pipelines.get(cacheKey)
    if (!p) {
      const mod = this.module(key, code)
      p = this.device!.createRenderPipeline({
        layout: "auto",
        vertex: { module: mod, entryPoint: "vs_main" },
        fragment: { module: mod, entryPoint: "fs_main", targets: [{ format }] },
        primitive: { topology: "triangle-strip" }
      })
      this.pipelines.set(cacheKey, p)
    }
    return p
  }

  /**
   * A 1×1 texture bound when a pass has no real 2D input.
   * @returns The texture.
   */
  private makeDummy2D(): GPUTexture {
    const tex = this.device!.createTexture({
      size: [1, 1],
      format: U8,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
    })
    this.device!.queue.writeTexture({ texture: tex }, new Uint8Array([0, 0, 0, 0]), { bytesPerRow: 4 }, [1, 1])
    return tex
  }

  /**
   * A 1×1×1 texture bound when there is no LUT.
   * @returns The texture.
   */
  private makeDummy3D(): GPUTexture {
    const tex = this.device!.createTexture({
      size: [1, 1, 1],
      dimension: "3d",
      format: U8,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
    })
    this.device!.queue.writeTexture(
      { texture: tex },
      new Uint8Array([0, 0, 0, 0]),
      { bytesPerRow: 4, rowsPerImage: 1 },
      [1, 1, 1]
    )
    return tex
  }

  /**
   * Creates a render target.
   * @param width - Width in pixels.
   * @param height - Height in pixels.
   * @param format - Texture format.
   * @returns The target.
   */
  private makeTarget(width: number, height: number, format: GPUTextureFormat): GpuTarget {
    const texture = this.device!.createTexture({
      size: [width, height],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC
    })
    return { texture, view: texture.createView(), width, height, format }
  }

  /**
   * (Re)creates the ping-pong, blur and coverage targets when the size changes.
   * @param width - Width in pixels.
   * @param height - Height in pixels.
   */
  private ensureTargets(width: number, height: number): void {
    if (this.targets.length > 0 && this.targets[0].width === width && this.targets[0].height === height) return
    for (const t of [...this.targets, ...this.blurTargets, ...this.coverageTargets]) t.texture.destroy()
    this.lastCleanTarget = null
    this.targets = [0, 1, 2].map(() => this.makeTarget(width, height, F16))
    const bw = Math.max(1, Math.round(width / 2))
    const bh = Math.max(1, Math.round(height / 2))
    this.blurTargets = [0, 1].map(() => this.makeTarget(bw, bh, U8))
    // Full-res float16 coverage ping-pong (band-free gradient masks).
    this.coverageTargets = [0, 1].map(() => this.makeTarget(width, height, F16))
  }

  /**
   * Writes a uniform block into the per-frame ring; returns its binding region.
   * @param data - The uniform values.
   * @returns The buffer, offset and size to bind.
   */
  private writeUniform(data: Float32Array): { buffer: GPUBuffer; offset: number; size: number } {
    const size = data.byteLength
    const offset = this.ringOffset
    this.device!.queue.writeBuffer(this.uniformRing!, offset, data)
    this.ringOffset = Math.ceil((offset + size) / UNIFORM_ALIGN) * UNIFORM_ALIGN
    return { buffer: this.uniformRing!, offset, size }
  }

  /**
   * Records one full-screen pass.
   * @param encoder - The command encoder.
   * @param key - Shader cache key.
   * @param code - The WGSL source.
   * @param targetView - Where to draw.
   * @param targetFormat - Its format.
   * @param uniforms - The pass's uniforms.
   * @param tex0 - First input texture.
   * @param tex1 - Second input texture.
   */
  // prettier-ignore
  private drawPass( // NOSONAR: called for every render pass; positional args avoid an options object per pass
    encoder: GPUCommandEncoder,
    key: string,
    code: string,
    targetView: GPUTextureView,
    targetFormat: GPUTextureFormat,
    uniforms: Float32Array,
    tex0: GPUTextureView,
    tex1?: GPUTextureView
  ): void {
    const pipe = this.pipeline(key, code, targetFormat)
    const region = this.writeUniform(uniforms)
    const entries: GPUBindGroupEntry[] = [
      { binding: 0, resource: { buffer: region.buffer, offset: region.offset, size: region.size } },
      { binding: 1, resource: this.sampler! },
      { binding: 2, resource: tex0 }
    ]
    if (tex1) entries.push({ binding: 3, resource: tex1 })
    const bindGroup = this.device!.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries })
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view: targetView, loadOp: "clear", clearValue: { r: 0, g: 0, b: 0, a: 0 }, storeOp: "store" }
      ]
    })
    pass.setPipeline(pipe)
    pass.setBindGroup(0, bindGroup)
    pass.draw(4)
    pass.end()
  }

  // ------------------------------------------------------------------ setup

  /**
   * Uploads the photo as the source texture.
   * @param source - The decoded photo.
   */
  setImage(source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage): void {
    const device = this.device
    if (!device) return
    if (this.sourceTex) this.sourceTex.destroy()
    this.linearColor = isLinearImage(source) ? source.color : null
    const tex = createSourceTexture(device, source)
    this.sourceTex = tex
    this.sourceW = source.width
    this.sourceH = source.height
  }

  /**
   * Registers a rasterised AI mask, or removes it.
   * @param maskId - The mask id.
   * @param source - The coverage bitmap, or null.
   */
  setMaskBitmap(maskId: string, source: ImageBitmap | OffscreenCanvas | null): void {
    const device = this.device
    if (!device) return
    const existing = this.aiMaskTex.get(maskId)
    if (existing) {
      existing.destroy()
      this.aiMaskTex.delete(maskId)
    }
    if (!source) return
    const tex = device.createTexture({
      size: [source.width, source.height],
      format: U8,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    })
    // No flipY: WebGPU's uv-space has v=0 at the top (vertex V-flip) and the
    // source image is uploaded unflipped, so a mask texel row 0 must be the
    // image top to align. (WebGL2 needs UNPACK_FLIP_Y because its output space
    // has v=0 at the bottom — that flip does NOT carry over to the WGSL port.)
    device.queue.copyExternalImageToTexture({ source }, { texture: tex }, [source.width, source.height])
    this.aiMaskTex.set(maskId, tex)
  }

  /**
   * Whether an AI mask's bitmap is uploaded.
   * @param maskId - The mask id.
   * @returns True when it is.
   */
  hasMaskBitmap(maskId: string): boolean {
    return this.aiMaskTex.has(maskId)
  }

  /**
   * Uploads a 3D LUT texture, or removes it.
   * @param lut - The parsed LUT, or null.
   */
  setLUT(lut: ParsedLUT | null): void {
    const device = this.device
    if (!device) return
    if (this.lutTex) {
      this.lutTex.destroy()
      this.lutTex = null
    }
    this.lutEnabled = false
    if (!lut) return
    const tex = device.createTexture({
      size: [lut.size, lut.size, lut.size],
      dimension: "3d",
      format: U8,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
    })
    // Expand RGB → RGBA for upload.
    const n = lut.size * lut.size * lut.size
    const rgba = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      rgba[i * 4] = lut.data[i * 3]
      rgba[i * 4 + 1] = lut.data[i * 3 + 1]
      rgba[i * 4 + 2] = lut.data[i * 3 + 2]
      rgba[i * 4 + 3] = 255
    }
    device.queue.writeTexture({ texture: tex }, rgba, { bytesPerRow: lut.size * 4, rowsPerImage: lut.size }, [
      lut.size,
      lut.size,
      lut.size
    ])
    this.lutTex = tex
    this.lutEnabled = true
  }

  /**
   * A brush mask's coverage texture, re-rasterised only when its strokes change.
   * @param mask - The brush mask.
   * @returns The texture.
   */
  private getBrushTexture(mask: Extract<Mask, { kind: "brush" }>): GPUTexture {
    const device = this.device!
    const version = `${mask.strokes.length}:${JSON.stringify(mask.strokes.at(-1)?.points.at(-1) ?? 0)}:${mask.strokes.reduce((n, s) => n + s.points.length, 0)}`
    const cached = this.brushTex.get(mask.id)
    if (cached?.version === version) return cached.tex
    const w = 1024
    const h = Math.max(1, Math.round((this.tu.srcSize[1] / Math.max(this.tu.srcSize[0], 1)) * 1024))
    const canvas = rasterizeBrushMask(mask, w, h)
    cached?.tex.destroy()
    const tex = device.createTexture({
      size: [w, h],
      format: U8,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    })
    // No flipY — same top-origin uv reasoning as setMaskBitmap above.
    device.queue.copyExternalImageToTexture({ source: canvas }, { texture: tex }, [w, h])
    this.brushTex.set(mask.id, { tex, version })
    return tex
  }

  // ------------------------------------------------------------- uniforms

  /**
   * Uniforms for the geometry pass.
   * @param settings - The develop settings.
   * @param applyCrop - Whether to apply the crop.
   * @returns The uniform block.
   */
  private geometryUniforms(settings: EditSettings, applyCrop: boolean): Float32Array {
    const g = settings.geometry
    const c = settings.crop
    const useCrop = applyCrop && c.enabled
    const rect = useCrop ? c.rect : { x: 0, y: 0, width: 1, height: 1 }
    const totalAngle = g.rotate + (useCrop ? c.angle : 0)
    const lens = settings.lensProfile
    const defr = settings.defringe
    const d = new Float32Array(8 * 4)
    const tu = this.tu
    d.set(tu.tile, 24)
    d.set(tu.srcRegion, 28)
    d.set([rect.x, rect.y, rect.width, rect.height], 0)
    const cover = coverScale(settings, tu.srcSize[0] / Math.max(tu.srcSize[1], 1), applyCrop)
    d.set(
      [degToRad(totalAngle), (g.scale / 100) * cover, g.aspect / 100, lens.enabled ? lens.distortion / 100 : 0],
      4
    )
    d.set([g.flipH ? -1 : 1, g.flipV ? -1 : 1, g.vertical / 100, g.horizontal / 100], 8)
    d.set(
      [
        g.xOffset / 100,
        -g.yOffset / 100,
        lens.enabled ? lens.caRed / 100 : 0,
        lens.enabled ? lens.caBlue / 100 : 0
      ],
      12
    )
    d.set(
      [
        defr.enabled ? clamp(defr.amount / 100, 0, 1) : 0,
        lens.enabled ? lens.vignetteAmount / 100 : 0,
        clamp(lens.vignetteMidpoint / 100, 0, 1),
        tu.srcSize[0] / Math.max(tu.srcSize[1], 1)
      ],
      16
    )
    d.set([g.rotate90 / 90, ...tu.srcSize, 0], 20)
    return d
  }

  /**
   * Uniforms for the global adjustment pass.
   * @param settings - The develop settings.
   * @returns The uniform block.
   */
  private adjustUniforms(settings: EditSettings): Float32Array {
    const { d, exposureOffset } = newAdjustUniformBlock(this.linearColor, settings)
    const gains = whiteBalanceGains(settings.temp, settings.tint)
    d.set([gains[0], gains[1], gains[2], settings.exposure + exposureOffset], 0)
    d.set([settings.contrast / 100, settings.highlights / 100, settings.shadows / 100, settings.whites / 100], 4)
    d.set([settings.blacks / 100, settings.vibrance / 100, settings.saturation / 100, settings.dehaze / 100], 8)
    if (this.linearColor) clearDisplayTone(d) // PV2 applies these in the linear prologue (d[28..29])
    const cg = settings.colorGrading
    const lutOn = this.lutEnabled && settings.lut.enabled && this.lutTex !== null
    d.set([settings.monochrome ? 1 : 0, lutOn ? 1 : 0, settings.lut.intensity / 100, cg.blending / 100], 12)
    d.set([cg.balance / 100], 16)
    COLOR_RANGES.forEach((range, i) => {
      const a = settings.hsl[range]
      d.set([a.hue / 100, a.sat / 100, a.lum / 100, 0], (5 + i) * 4)
    })
    /**
     * RGB offset for a colour-grading wheel.
     * @param wheel - Hue in degrees and saturation 0-100.
     * @returns The tint to add.
     */
    const wheelTint = (wheel: { hue: number; sat: number }): [number, number, number] => {
      const [r, g2, b] = hslToRgb(wheel.hue, 1, 0.5)
      const s = wheel.sat / 100
      return [(r - 0.5) * s, (g2 - 0.5) * s, (b - 0.5) * s]
    }
    d.set([...wheelTint(cg.shadows), 0], 13 * 4)
    d.set([...wheelTint(cg.midtones), 0], 14 * 4)
    d.set([...wheelTint(cg.highlights), 0], 15 * 4)
    d.set([cg.shadows.lum / 100, cg.midtones.lum / 100, cg.highlights.lum / 100, 0], 16 * 4)
    return d
  }

  /**
   * Uniforms for the coverage pass: shape + refine + combineMode (d[0].w).
   * @param mask - The mask.
   * @param combineMode - Shader code of the combine mode.
   * @returns The uniform block.
   */
  private coverageUniforms(mask: Mask, combineMode: number): Float32Array {
    const d = new Float32Array(8 * 4)
    // Shapes, refine radius and aspect are in full-frame units, even when the target is one tile.
    const tu = this.tu
    d.set(tu.tile, 28)
    let kind = 0
    if (mask.kind === "linear") kind = 1
    else if (mask.kind === "radial") kind = 2
    d.set([kind, mask.invert ? 1 : 0, mask.density / 100, combineMode], 0)
    if (mask.kind === "linear") d.set([mask.x0, mask.y0, mask.x1, mask.y1], 4)
    else d.set([0, 0, 0, 1], 4)
    if (mask.kind === "radial") {
      d.set([mask.cx, mask.cy, mask.rx, mask.ry], 8)
      d.set([degToRad(mask.angle), mask.feather / 100], 12)
    } else {
      d.set([0.5, 0.5, 0.3, 0.3], 8)
      d.set([0, 0.5], 12)
    }
    d.set(
      [(mask.refineExpand ?? 0) / 100, (mask.refineSmooth ?? 0) / 100, 1 / tu.outputWidth, 1 / tu.outputHeight],
      24
    )
    return d
  }

  /**
   * Uniforms for applying a group's base adjustments through prebaked coverage.
   * @param base - The group's base mask.
   * @param overlayOnly - Draw only the red mask overlay.
   * @returns The uniform block.
   */
  private maskApplyUniforms(base: Mask, overlayOnly: boolean): Float32Array {
    const d = new Float32Array(8 * 4)
    d.set([3, 0, 1, overlayOnly ? 1 : 0], 0) // kind=3 (prebaked), invert=0, density=1
    const a = base.adjustments
    d.set([a.exposure, a.contrast / 100], 14)
    d.set([a.highlights / 100, a.shadows / 100, a.whites / 100, a.blacks / 100], 16)
    d.set([a.temp / 100, a.tint / 100, a.saturation / 100, a.clarity / 100], 20)
    return d
  }

  /**
   * Renders a mask group's combined coverage into a coverage target.
   * @param encoder - The command encoder.
   * @param group - The mask group.
   * @returns The target holding the coverage.
   */
  private buildGroupCoverage(encoder: GPUCommandEncoder, group: MaskGroup): GpuTarget {
    let cur = this.coverageTargets[0]
    let alt = this.coverageTargets[1]
    // Base starts the group ("new"); prevCov (alt) is bound but unread.
    this.drawPass(
      encoder,
      "coverage",
      MODULE_COVERAGE,
      cur.view,
      F16,
      this.coverageUniforms(group.base, 0),
      alt.view,
      this.maskTextureFor(group.base)
    )
    for (const component of group.components) {
      if (!component.enabled) continue
      if (component.kind.startsWith("ai-") && !this.aiMaskTex.has(component.id)) continue
      this.drawPass(
        encoder,
        "coverage",
        MODULE_COVERAGE,
        alt.view,
        F16,
        this.coverageUniforms(component, combineCode(combineModeOf(component))),
        cur.view,
        this.maskTextureFor(component)
      )
      ;[cur, alt] = [alt, cur]
    }
    return cur
  }

  // ------------------------------------------------------------------ render

  /**
   * The 3D LUT texture view for a render (the dummy when the LUT is off or not loaded).
   * @param settings - The edit settings.
   * @returns The view.
   */
  private lutView(settings: EditSettings): GPUTextureView {
    const tex = this.lutEnabled && settings.lut.enabled && this.lutTex ? this.lutTex : this.dummy3D!
    return tex.createView({ dimension: "3d" })
  }

  /**
   * Per-group passes: folds each group's components' coverage, then applies the group's base adjustments once
   * through the combined coverage, ping-ponging between two targets.
   * @param encoder - The command encoder.
   * @param groups - The mask groups.
   * @param first - The target holding the adjusted image.
   * @param other - The spare target.
   * @returns The target holding the result, then the spare one.
   */
  private applyMaskGroups(
    encoder: GPUCommandEncoder,
    groups: ReturnType<typeof groupMasks>,
    first: GpuTarget,
    other: GpuTarget
  ): [GpuTarget, GpuTarget] {
    let current = first
    let spare = other
    for (const group of groups) {
      if (!group.base.enabled) continue
      if (group.base.kind.startsWith("ai-") && !this.aiMaskTex.has(group.base.id)) continue
      const coverage = this.buildGroupCoverage(encoder, group)
      this.drawPass(
        encoder,
        "mask",
        MODULE_MASK,
        spare.view,
        F16,
        this.maskApplyUniforms(group.base, false),
        current.view,
        coverage.view
      )
      ;[current, spare] = [spare, current]
    }
    return [current, spare]
  }

  /**
   * Renders to the bound canvas at its current size.
   * @param settings - The develop settings.
   * @param masks - The photo's masks.
   * @param opts - Crop, overlay and before/after options.
   */
  render(settings: EditSettings, masks: Mask[], opts: RenderOptions): void {
    const device = this.device
    if (!device || !this.sourceTex || !this.context) return
    const width = this.canvas.width
    const height = this.canvas.height
    if (width === 0 || height === 0) return
    this.tu = tileUniforms(opts.tile ?? null, width, height, false, this.sourceW, this.sourceH)
    this.ensureTargets(width, height)
    // A crop resizes the canvas. Safari keeps showing the previous frame under the new one (a ghost of the uncropped
    // photo) unless the context is configured again for the new size.
    const size = `${width}x${height}`
    if (size !== this.configuredSize) {
      this.context.configure({ device, format: this.canvasFormat, alphaMode: "opaque" })
      this.configuredSize = size
    }
    this.ringOffset = 0

    const encoder = device.createCommandEncoder()
    const [t0, t1, t2] = this.targets
    const srcView = this.sourceTex.createView()

    this.drawPass(
      encoder,
      "geometry",
      MODULE_GEOMETRY,
      t0.view,
      F16,
      this.geometryUniforms(settings, opts.applyCrop),
      srcView
    )

    // A linear RAW's "original" is its as-shot rendering (ADJUST at defaults), not the raw camera data.
    const original = opts.showOriginal && !this.linearColor
    if (!original)
      this.drawPass(
        encoder,
        "adjust",
        MODULE_ADJUST,
        t1.view,
        F16,
        // "Before" of a PV2 RAW: as shot, in the photo's own camera look (ADR-0032).
        this.adjustUniforms(opts.showOriginal ? keepPhotoMatch(createDefaultEditSettings(), settings) : settings),
        t0.view,
        this.lutView(settings)
      )
    if (opts.showOriginal) {
      this.lastCleanTarget = original ? t0 : t1
      this.present(encoder, this.lastCleanTarget)
      device.queue.submit([encoder.finish()])
      return
    }

    // Per-group passes: fold each group's components' coverage, then apply the
    // group's base adjustments once through the combined coverage.
    const groups = groupMasks(masks)
    const [current, spare] = this.applyMaskGroups(encoder, groups, t1, t2)

    const blur = this.passBlur(encoder, current)
    const grainSeed = opts.grainSeed ?? 42

    this.drawPass(
      encoder,
      "finish",
      MODULE_FINISH,
      spare.view,
      F16,
      finishUniforms(settings, current, grainSeed, this.tu),
      current.view,
      blur.view
    )
    this.lastCleanTarget = spare

    // Overlay tints the combined coverage of the group the selected mask is in.
    const overlayId = opts.maskOverlayId
    const overlayGroup = overlayId
      ? groups.find(g => g.base.id === overlayId || g.components.some(c => c.id === overlayId))
      : undefined
    const overlayRenderable =
      !!overlayGroup &&
      overlayGroup.base.enabled &&
      (!overlayGroup.base.kind.startsWith("ai-") || this.aiMaskTex.has(overlayGroup.base.id))

    if (overlayGroup && overlayRenderable) {
      const canvasView = this.context.getCurrentTexture().createView()
      const coverage = this.buildGroupCoverage(encoder, overlayGroup)
      this.drawPass(
        encoder,
        "mask",
        MODULE_MASK,
        canvasView,
        this.canvasFormat,
        this.maskApplyUniforms(overlayGroup.base, true),
        spare.view,
        coverage.view
      )
    } else {
      this.present(encoder, spare)
    }
    device.queue.submit([encoder.finish()])
  }

  /**
   * A mask's coverage texture view (a dummy for shape masks).
   * @param mask - The mask.
   * @returns The texture view.
   */
  private maskTextureFor(mask: Mask): GPUTextureView {
    if (mask.kind === "brush") return this.getBrushTexture(mask).createView()
    if (mask.kind.startsWith("ai-")) {
      const tex = this.aiMaskTex.get(mask.id)
      if (tex) return tex.createView()
    }
    return this.dummy2D!.createView()
  }

  /**
   * Separable half-resolution Gaussian blur.
   * @param encoder - The command encoder.
   * @param source - The input.
   * @returns The blurred target.
   */
  private passBlur(encoder: GPUCommandEncoder, source: GpuTarget): GpuTarget {
    const [bA, bB] = this.blurTargets
    const h = new Float32Array([1 / bA.width, 0, 0, 0])
    this.drawPass(encoder, "blur", MODULE_BLUR, bA.view, U8, h, source.view)
    const vDir = new Float32Array([0, 1 / bA.height, 0, 0])
    this.drawPass(encoder, "blur", MODULE_BLUR, bB.view, U8, vDir, bA.view)
    return bB
  }

  /**
   * Copies a target to the canvas.
   * @param encoder - The command encoder.
   * @param source - The target to show.
   */
  private present(encoder: GPUCommandEncoder, source: GpuTarget): void {
    const canvasView = this.context!.getCurrentTexture().createView()
    this.drawPass(
      encoder,
      "copy",
      MODULE_COPY,
      canvasView,
      this.canvasFormat,
      new Float32Array([0, 0, 0, 0]),
      source.view
    )
  }

  // ---------------------------------------------------------------- readback

  /**
   * Reads back the last clean render, downscaled, for the histogram.
   * @param maxDim - Longest side of the sample.
   * @returns The pixels, or null before the first render.
   */
  async sampleCleanOutput(maxDim = 256): Promise<ImageData | null> {
    const device = this.device
    const source = this.lastCleanTarget
    if (!device || !source) return null
    const scale = Math.min(1, maxDim / Math.max(source.width, source.height))
    const w = Math.max(1, Math.round(source.width * scale))
    const h = Math.max(1, Math.round(source.height * scale))
    if (this.histTarget?.width !== w || this.histTarget.height !== h) {
      this.histTarget?.texture.destroy()
      this.histTarget = this.makeTarget(w, h, U8)
    }
    const encoder = device.createCommandEncoder()
    this.ringOffset = 0
    this.drawPass(
      encoder,
      "copy",
      MODULE_COPY,
      this.histTarget.view,
      U8,
      new Float32Array([0, 0, 0, 0]),
      source.view
    )
    const bytesPerRow = Math.ceil((w * 4) / 256) * 256
    const readBuffer = device.createBuffer({
      size: bytesPerRow * h,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    })
    encoder.copyTextureToBuffer({ texture: this.histTarget.texture }, { buffer: readBuffer, bytesPerRow }, [w, h])
    device.queue.submit([encoder.finish()])
    await readBuffer.mapAsync(GPUMapMode.READ)
    const mapped = new Uint8Array(readBuffer.getMappedRange())
    const out = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) {
      out.set(mapped.subarray(y * bytesPerRow, y * bytesPerRow + w * 4), y * w * 4)
    }
    readBuffer.unmap()
    readBuffer.destroy()
    return new ImageData(out, w, h)
  }

  /**
   * Reads back the last clean render as full-resolution float RGBA for 16-bit export.
   * @returns The float pixels, or null.
   */
  async readFloatRGBA(): Promise<{ data: Float32Array; width: number; height: number } | null> {
    const device = this.device
    const source = this.lastCleanTarget
    if (!device || source?.format !== F16) return null
    const { width, height } = source
    const bytesPerRow = Math.ceil((width * 8) / 256) * 256 // rgba16float = 8 bytes/px
    const readBuffer = device.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    })
    const encoder = device.createCommandEncoder()
    encoder.copyTextureToBuffer({ texture: source.texture }, { buffer: readBuffer, bytesPerRow }, [width, height])
    device.queue.submit([encoder.finish()])
    await readBuffer.mapAsync(GPUMapMode.READ)
    const mapped = new DataView(readBuffer.getMappedRange())
    const data = new Float32Array(width * height * 4)
    // Flip rows to bottom-up so the encoders (which expect readPixels order) match.
    for (let y = 0; y < height; y++) {
      const srcRow = y * bytesPerRow
      const dstRow = (height - 1 - y) * width * 4
      for (let x = 0; x < width * 4; x++) {
        data[dstRow + x] = halfToFloat(mapped.getUint16(srcRow + x * 2, true))
      }
    }
    readBuffer.unmap()
    readBuffer.destroy()
    return { data, width, height }
  }

  /**
   * A bitmap of the last clean render (read back through a buffer, since a WebGPU canvas can't be drawn).
   * @returns The bitmap, or null.
   */
  async snapshot(): Promise<ImageBitmap | null> {
    const t = this.lastCleanTarget
    if (!t) return null
    // A WebGPU canvas can't be drawImage'd, so read the clean target back through
    // a GPU buffer (full resolution) and rebuild an ImageBitmap.
    const img = await this.sampleCleanOutput(Math.max(t.width, t.height))
    return img ? createImageBitmap(img) : null
  }

  /**
   * Whether this renderer can produce a high-bit-depth readback.
   * @returns True when WebGPU is available.
   */
  supportsHighBitDepth(): boolean {
    return this.available
  }

  /** Destroys every GPU resource. */
  dispose(): void {
    for (const t of [...this.targets, ...this.blurTargets, ...this.coverageTargets]) t.texture.destroy()
    this.histTarget?.texture.destroy()
    this.sourceTex?.destroy()
    this.lutTex?.destroy()
    this.dummy2D?.destroy()
    this.dummy3D?.destroy()
    for (const { tex } of this.brushTex.values()) tex.destroy()
    for (const tex of this.aiMaskTex.values()) tex.destroy()
    this.brushTex.clear()
    this.aiMaskTex.clear()
    this.uniformRing?.destroy()
    this.targets = []
    this.blurTargets = []
    this.coverageTargets = []
    this.histTarget = null
    this.lastCleanTarget = null
    this.available = false
    this.device = null
  }
}
