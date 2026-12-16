/**
 * The draw machinery of the WebGPU pipeline: pipelines, the uniform ring, the per-size render targets, and the
 * passes made of several draws (mask coverage and apply, blur, present).
 */

import { coverageUniforms, maskApplyUniforms } from "../helpers"
import { MODULE_BLUR, MODULE_COPY, MODULE_COVERAGE, MODULE_MASK } from "../constants"
import type { groupMasks, MaskGroup } from "@/core/entities/masks"
import type { GpuTarget, PoolEntry, RenderSet } from "@/core/render/types"
import {
  acquireEntry,
  claimCoverageSlot,
  coverageKey,
  coverageSteps,
  foldCoverage,
  lookupCoverage,
  setTargets
} from "@/core/render/helpers"
import { F16, R16, U8, UNIFORM_ALIGN } from "@/core/render/constants"
import { WebGPUResources } from "./webgpu-resources.service"

export class WebGPUPasses extends WebGPUResources {
  /** Target sets by canvas size, most recently used first (max 2: Develop alternates full and draft size). */
  protected readonly pool: PoolEntry<RenderSet<GpuTarget>>[] = []
  /** The set of the current render's canvas size. */
  protected set: RenderSet<GpuTarget> | null = null
  /** Render counter: a coverage cache slot used this frame is never evicted in it. */
  protected frame = 0
  private readonly pipelines = new Map<string, GPURenderPipeline>()
  private readonly modules = new Map<string, GPUShaderModule>()
  protected ringOffset = 0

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
   * Creates a render target.
   * @param width - Width in pixels.
   * @param height - Height in pixels.
   * @param format - Texture format.
   * @returns The target.
   */
  protected makeTarget(width: number, height: number, format: GPUTextureFormat): GpuTarget {
    const texture = this.device!.createTexture({
      size: [width, height],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC
    })
    return { texture, view: texture.createView(), width, height, format }
  }

  /**
   * Selects the target set of this canvas size, creating it (and evicting the least recently used size) if needed.
   * `lastCleanTarget` stays valid: it lives in the previous (most recently used) set, which is never evicted here.
   * @param width - Width in pixels.
   * @param height - Height in pixels.
   * @returns The set.
   */
  protected ensureTargets(width: number, height: number): RenderSet<GpuTarget> {
    const bw = Math.max(1, Math.round(width / 2))
    const bh = Math.max(1, Math.round(height / 2))
    this.set = acquireEntry(
      this.pool,
      `${width}x${height}`,
      () => ({
        targets: [0, 1, 2].map(() => this.makeTarget(width, height, F16)),
        blurTargets: [0, 1].map(() => this.makeTarget(bw, bh, U8)),
        // Full-res float16 coverage ping-pong (band-free gradient masks).
        coverageTargets: [0, 1].map(() => this.makeTarget(width, height, F16)),
        geometryKey: null,
        coverage: new Map()
      }),
      set => {
        for (const t of setTargets(set)) t.texture.destroy()
      }
    )
    return this.set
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
  protected drawPass( // NOSONAR: called for every render pass; positional args avoid an options object per pass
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

  // ----------------------------------------------------------------- passes

  /**
   * A mask group's combined coverage: cached per group (shape inputs only, never its adjustments), else rendered
   * into a coverage target.
   * @param encoder - The command encoder.
   * @param group - The mask group.
   * @returns The target holding the coverage.
   */
  protected buildGroupCoverage(encoder: GPUCommandEncoder, group: MaskGroup): GpuTarget {
    const set = this.set!
    const steps = coverageSteps(group, id => this.aiMaskTex.has(id))
    const key = coverageKey(group.base, steps, this.tu, this.detailScale, id => this.aiGen.get(id))
    const hit = lookupCoverage(set.coverage, key, this.frame)
    if (hit) return hit
    const { width, height } = set.targets[0]
    const dest = claimCoverageSlot(set.coverage, key, this.frame, () => this.makeTarget(width, height, R16))
    // The base starts the group ("new"; its prevCov is bound but unread).
    return foldCoverage(group.base, steps, set.coverageTargets, dest, (m, prev, out, mode) =>
      this.drawPass(
        encoder,
        "coverage",
        MODULE_COVERAGE,
        out.view,
        out.format,
        coverageUniforms(m, mode, this.tu, this.detailScale),
        prev.view,
        this.maskTextureFor(m)
      )
    )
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
  protected applyMaskGroups(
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
        maskApplyUniforms(group.base, false),
        current.view,
        coverage.view
      )
      ;[current, spare] = [spare, current]
    }
    return [current, spare]
  }

  /**
   * Separable half-resolution Gaussian blur.
   * @param encoder - The command encoder.
   * @param source - The input.
   * @returns The blurred target.
   */
  protected passBlur(encoder: GPUCommandEncoder, source: GpuTarget): GpuTarget {
    const [bA, bB] = this.set!.blurTargets
    const h = new Float32Array([1 / bA.width, 0, this.detailScale, 0])
    this.drawPass(encoder, "blur", MODULE_BLUR, bA.view, U8, h, source.view)
    const vDir = new Float32Array([0, 1 / bA.height, this.detailScale, 0])
    this.drawPass(encoder, "blur", MODULE_BLUR, bB.view, U8, vDir, bA.view)
    return bB
  }

  /**
   * Copies a target to the canvas.
   * @param encoder - The command encoder.
   * @param source - The target to show.
   */
  protected present(encoder: GPUCommandEncoder, source: GpuTarget): void {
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
}
