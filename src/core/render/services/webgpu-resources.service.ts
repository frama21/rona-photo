/**
 * The device of the WebGPU renderer and the textures uploaded into it: the source photo, the LUT, and the brush and
 * AI mask coverage.
 */

import {
  createDummy2D,
  createDummy3D,
  createLutTexture,
  createSourceTexture,
  isLinearImage,
  rasterizeBrushMask,
  webgpuRequiredLimits
} from "../helpers"
import type { EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import type { ParsedLUT } from "@/core/render/types"
import type { DisplayImage, LinearImage, RawColor } from "@/core/color/types"
import { brushVersion, tileUniforms } from "@/core/render/helpers"
import { U8 } from "@/core/render/constants"

export class WebGPUResources {
  protected readonly canvas: HTMLCanvasElement | OffscreenCanvas
  protected device: GPUDevice | null = null
  protected context: GPUCanvasContext | null = null
  protected canvasFormat: GPUTextureFormat = "bgra8unorm"
  protected sampler: GPUSampler | null = null
  private readyPromise: Promise<void> | null = null
  protected available = false

  protected sourceTex: GPUTexture | null = null
  /** Camera colour of a PV2 linear source (null: display-referred source). */
  protected linearColor: RawColor | null = null
  protected sourceW = 0
  protected sourceH = 0
  /** Full-frame placement of the current render's target (`RenderOptions.tile`; identity for a normal render). */
  protected tu = tileUniforms(null, 1, 1, false)
  /** Scale of the detail parameters for the current render (ADR-0049). */
  protected detailScale = 1
  /** Bumped on every source texture change (`setImage`, device loss): part of the geometry cache key. */
  protected sourceVersion = 0
  protected lutTex: GPUTexture | null = null
  protected lutEnabled = false
  protected dummy2D: GPUTexture | null = null
  protected dummy3D: GPUTexture | null = null
  protected readonly brushTex = new Map<string, { tex: GPUTexture; version: string }>()
  /** Upload generation per AI mask id (cache key: a re-upload is a new texture). */
  protected readonly aiGen = new Map<string, number>()
  private genCounter = 0
  protected readonly aiMaskTex = new Map<string, GPUTexture>()
  protected uniformRing: GPUBuffer | null = null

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
      this.dummy2D = createDummy2D(device)
      this.dummy3D = createDummy3D(device)
      // A lost device must not keep reporting itself as available.
      device.lost.then(() => {
        this.sourceVersion++
        this.available = false
      })
      this.available = true
    } catch {
      this.available = false
    }
  }

  // ------------------------------------------------------------------ setup

  /**
   * Uploads the photo as the source texture.
   * @param source - The decoded photo.
   */
  setImage(
    source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage | DisplayImage
  ): void {
    const device = this.device
    if (!device) return
    if (this.sourceTex) this.sourceTex.destroy()
    this.linearColor = isLinearImage(source) ? source.color : null
    const tex = createSourceTexture(device, source)
    this.sourceTex = tex
    this.sourceVersion++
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
    this.aiGen.set(maskId, ++this.genCounter)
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
    this.lutTex = createLutTexture(device, lut)
    this.lutEnabled = true
  }

  /**
   * A brush mask's coverage texture, re-rasterised only when its strokes change.
   * @param mask - The brush mask.
   * @returns The texture.
   */
  private getBrushTexture(mask: Extract<Mask, { kind: "brush" }>): GPUTexture {
    const device = this.device!
    const version = brushVersion(mask)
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

  /**
   * The 3D LUT texture view for a render (the dummy when the LUT is off or not loaded).
   * @param settings - The edit settings.
   * @returns The view.
   */
  protected lutView(settings: EditSettings): GPUTextureView {
    const tex = this.lutEnabled && settings.lut.enabled && this.lutTex ? this.lutTex : this.dummy3D!
    return tex.createView({ dimension: "3d" })
  }

  /**
   * A mask's coverage texture view (a dummy for shape masks).
   * @param mask - The mask.
   * @returns The texture view.
   */
  protected maskTextureFor(mask: Mask): GPUTextureView {
    if (mask.kind === "brush") return this.getBrushTexture(mask).createView()
    if (mask.kind.startsWith("ai-")) {
      const tex = this.aiMaskTex.get(mask.id)
      if (tex) return tex.createView()
    }
    return this.dummy2D!.createView()
  }
}
