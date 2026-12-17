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

import { adjustUniforms, coverScale, maskApplyUniforms, readHalfFloatRows, readRgba8 } from "../helpers"
import { createDefaultEditSettings, keepPhotoMatch, type EditSettings } from "@/core/entities/edit-settings"
import { MODULE_ADJUST, MODULE_COPY, MODULE_FINISH, MODULE_GEOMETRY, MODULE_MASK } from "../constants"
import { groupMasks, type Mask, type MaskGroup } from "@/core/entities/masks"
import type { GpuTarget, Renderer, RenderOptions } from "@/core/render/types"
import { finishUniforms, geometryKey, geometryUniforms, setTargets, tileUniforms } from "@/core/render/helpers"
import { F16, U8 } from "@/core/render/constants"
import { WebGPUPasses } from "./webgpu-passes.service"

export class WebGPURenderer extends WebGPUPasses implements Renderer {
  readonly backend = "webgpu" as const
  /** The canvas size the context was last configured for. */
  private configuredSize = ""
  private histTarget: GpuTarget | null = null
  private lastCleanTarget: GpuTarget | null = null

  // ------------------------------------------------------------------ render

  /**
   * The group the selected mask belongs to (base or any component), when it can be drawn as an overlay.
   * @param groups - The mask groups.
   * @param overlayId - The selected mask's id.
   * @returns The group, or undefined when there is none or it cannot render yet.
   */
  private renderableOverlayGroup(
    groups: MaskGroup[],
    overlayId: string | null | undefined
  ): MaskGroup | undefined {
    if (!overlayId) return undefined
    const group = groups.find(g => g.base.id === overlayId || g.components.some(c => c.id === overlayId))
    if (!group?.base.enabled) return undefined
    return !group.base.kind.startsWith("ai-") || this.aiMaskTex.has(group.base.id) ? group : undefined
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
    this.detailScale = opts.detailScale ?? 1
    const set = this.ensureTargets(width, height)
    this.frame++
    // A crop resizes the canvas. Safari keeps showing the previous frame under the new one (a ghost of the uncropped
    // photo) unless the context is configured again for the new size.
    const size = `${width}x${height}`
    if (size !== this.configuredSize) {
      this.context.configure({ device, format: this.canvasFormat, alphaMode: "opaque" })
      this.configuredSize = size
    }
    this.ringOffset = 0

    const encoder = device.createCommandEncoder()
    const [t0, t1, t2] = set.targets

    // t0 is written only by the geometry pass: skip it while none of its inputs changed.
    const cover = coverScale(settings, this.tu.srcSize[0] / Math.max(this.tu.srcSize[1], 1), opts.applyCrop)
    const gKey = geometryKey(settings, opts.applyCrop, this.tu, cover, width, height, this.sourceVersion)
    if (set.geometryKey !== gKey) {
      const uniforms = geometryUniforms(settings, opts.applyCrop, this.tu, cover)
      this.drawPass(encoder, "geometry", MODULE_GEOMETRY, t0.view, F16, uniforms, this.sourceTex.createView())
      set.geometryKey = gKey
    }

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
        adjustUniforms(
          this.linearColor,
          opts.showOriginal ? keepPhotoMatch(createDefaultEditSettings(), settings) : settings,
          this.lutEnabled && this.lutTex !== null
        ),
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
      finishUniforms(settings, current, grainSeed, this.tu, this.detailScale, opts.outputSharpen ?? 0),
      current.view,
      blur.view
    )
    this.lastCleanTarget = spare

    // Overlay tints the combined coverage of the group the selected mask is in.
    const overlayGroup = this.renderableOverlayGroup(groups, opts.maskOverlayId)

    if (overlayGroup) {
      const canvasView = this.context.getCurrentTexture().createView()
      const coverage = this.buildGroupCoverage(encoder, overlayGroup)
      this.drawPass(
        encoder,
        "mask",
        MODULE_MASK,
        canvasView,
        this.canvasFormat,
        maskApplyUniforms(overlayGroup.base, true),
        spare.view,
        coverage.view
      )
    } else {
      this.present(encoder, spare)
    }
    device.queue.submit([encoder.finish()])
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
    return readRgba8(device, encoder, this.histTarget.texture, w, h)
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
    return { data: await readHalfFloatRows(device, source.texture, width, height), width, height }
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
    for (const entry of this.pool) for (const t of setTargets(entry.value)) t.texture.destroy()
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
    this.pool.length = 0
    this.set = null
    this.histTarget = null
    this.lastCleanTarget = null
    this.available = false
    this.device = null
  }
}
