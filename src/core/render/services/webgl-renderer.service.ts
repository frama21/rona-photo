/**
 * WebGL2 multi-pass image pipeline (TDD §5.2/§5.3).
 * Pass order: GEOMETRY → ADJUST → per-mask → BLUR(half-res H+V) → FINISH → screen.
 * Falls back gracefully: callers should check `isAvailable` and use the CPU
 * renderer when WebGL2 is missing (TDD §14.1 GPU error strategy).
 */

import { coverScale, halfToFloat, readPixelsAsync, reupload } from "../helpers"
import {
  createDefaultEditSettings,
  keepPhotoMatch,
  type EditSettings,
  type PhotoMatch
} from "@/core/entities/edit-settings"
import { groupMasks, type Mask, type MaskGroup } from "@/core/entities/masks"
import type { PoolEntry, Renderer, RenderOptions, RenderSet, Target } from "@/core/render/types"
import {
  acquireEntry,
  claimCoverageSlot,
  coverageKey,
  coverageSteps,
  createGlRenderSet,
  createGlTarget,
  deleteGlRenderSet,
  deleteGlTarget,
  foldCoverage,
  geometryKey,
  lookupCoverage,
  tileUniforms
} from "@/core/render/helpers"
import { WebGLPasses } from "./webgl-passes.service"

export class RonaRenderer extends WebGLPasses implements Renderer {
  readonly backend = "webgl2" as const
  /** Target sets by canvas size, most recently used first (max 2: Develop alternates full and draft size). */
  private readonly pool: PoolEntry<RenderSet<Target>>[] = []
  /** Render counter: a coverage cache slot used this frame is never evicted in it. */
  private frame = 0
  /**
   * Last rendered image WITHOUT the red mask-overlay tint. The histogram must
   * read this, never the canvas — the canvas may carry the overlay, which
   * would make the histogram jump while painting a mask that changes nothing.
   */
  private lastCleanTarget: Target | null = null
  /** Small RGBA8 target used to read pixels back for the histogram. */
  private histTarget: Target | null = null

  /**
   * A mask group's combined coverage: cached per group (shape inputs only, never its adjustments), else rendered
   * into a coverage target.
   * @param group - The mask group.
   * @returns The target holding the coverage.
   */
  private buildGroupCoverage(group: MaskGroup): Target {
    const set = this.set!
    const steps = coverageSteps(group, id => this.aiMaskTex.has(id))
    const key = coverageKey(group.base, steps, this.tu, this.detailScale, id => this.aiGen.get(id))
    const hit = lookupCoverage(set.coverage, key, this.frame)
    if (hit) return hit
    const dest = claimCoverageSlot(set.coverage, key, this.frame, () =>
      createGlTarget(this.gl!, set.targets[0].width, set.targets[0].height, this.floatRenderable ? "r16f" : "r8")
    )
    return foldCoverage(group.base, steps, set.coverageTargets, dest, (m, prev, out, mode) =>
      this.passCoverage(m, prev, out, mode)
    )
  }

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
   * Re-uploads the source texture when the photo's colour match changed (a PV2 RAW only).
   * @param gl - The GL context.
   * @param tex - The source texture.
   * @param match - The photo's colour match now.
   */
  private syncDisplayMatch(gl: WebGL2RenderingContext, tex: WebGLTexture, match: PhotoMatch | undefined): void {
    if (!this.displayLinear || match === this.displayMatch) return
    reupload(gl, tex, this.displayLinear, match)
    this.sourceVersion++
    this.displayMatch = match
  }

  /**
   * Applies each enabled mask group to the image, ping-ponging between two targets.
   * @param groups - The mask groups.
   * @param first - The target that holds the adjusted image.
   * @param second - The spare target.
   * @returns The target that holds the result, and the spare one.
   */
  private passGroups(groups: MaskGroup[], first: Target, second: Target): [Target, Target] {
    let current = first
    let spare = second
    for (const group of groups) {
      if (!group.base.enabled) continue
      // AI masks render once their bitmap has been registered (Phase 3)
      if (group.base.kind.startsWith("ai-") && !this.aiMaskTex.has(group.base.id)) continue
      const coverage = this.buildGroupCoverage(group)
      this.passMaskApply(group.base, coverage, current, spare, false)
      ;[current, spare] = [spare, current]
    }
    return [current, spare]
  }

  /**
   * Renders to the bound canvas at its current width/height.
   * @param settings - The develop settings.
   * @param masks - The photo's masks.
   * @param opts - Crop, overlay and before/after options.
   */
  render(settings: EditSettings, masks: Mask[], opts: RenderOptions): void {
    const gl = this.gl
    if (!gl || !this.sourceTex) return
    const width = this.canvas.width
    const height = this.canvas.height
    if (width === 0 || height === 0) return
    this.syncDisplayMatch(gl, this.sourceTex, settings.cameraProfile.match)
    this.tu = tileUniforms(opts.tile ?? null, width, height, true, this.sourceWidth, this.sourceHeight)
    this.detailScale = opts.detailScale ?? 1
    this.outputSharpen = opts.outputSharpen ?? 0
    // lastCleanTarget stays valid across a size switch: it lives in the previous (most recently used) set, which
    // the pool never evicts for a new size.
    this.set = acquireEntry(
      this.pool,
      `${width}x${height}`,
      () => createGlRenderSet(gl, width, height, this.floatRenderable),
      set => deleteGlRenderSet(gl, set)
    )
    this.frame++
    gl.bindVertexArray(this.vao)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)

    const [t0, t1, t2] = this.set.targets

    // t0 is written only by the geometry pass: skip it while none of its inputs changed.
    const cover = coverScale(settings, this.tu.srcSize[0] / Math.max(this.tu.srcSize[1], 1), opts.applyCrop)
    const gKey = geometryKey(settings, opts.applyCrop, this.tu, cover, width, height, this.sourceVersion)
    if (this.set.geometryKey !== gKey) {
      this.passGeometry(settings, t0, opts.applyCrop, cover)
      this.set.geometryKey = gKey
    }

    if (opts.showOriginal) {
      // PV2: "before" is the as-shot rendering in the photo's own camera look (ADR-0032), not the bundled profile.
      if (this.linearColor) this.passAdjust(keepPhotoMatch(createDefaultEditSettings(), settings), t0, t1)
      this.lastCleanTarget = this.linearColor ? t1 : t0
      this.passCopy(this.lastCleanTarget, null)
      return
    }

    this.passAdjust(settings, t0, t1)

    // Per-group passes with ping-pong between t1 and t2: each group folds its
    // components' coverage together, then applies its base adjustments once.
    const groups = groupMasks(masks)
    const [current, spare] = this.passGroups(groups, t1, t2)

    const blur = this.passBlur(current)
    const grainSeed = opts.grainSeed ?? 42

    // The overlay tints the combined coverage of the group the selected mask
    // belongs to (base or any component).
    const overlayGroup = this.renderableOverlayGroup(groups, opts.maskOverlayId)

    // Always finish into a target (never straight to screen) so the histogram
    // has a clean, overlay-free image to sample. The extra blit is one cheap
    // fullscreen quad.
    this.passFinish(settings, current, blur, spare, grainSeed)
    this.lastCleanTarget = spare

    if (overlayGroup) {
      const coverage = this.buildGroupCoverage(overlayGroup)
      this.passMaskApply(overlayGroup.base, coverage, spare, null, true)
    } else {
      this.passCopy(spare, null)
    }
  }

  /**
   * Reads back the last rendered image without the mask overlay, downscaled,
   * for histogram computation (PRD L3.1: the histogram reflects the photo).
   * @param maxDim - Longest side of the sample.
   * @returns The pixels, or null before the first render.
   */
  async sampleCleanOutput(maxDim = 256): Promise<ImageData | null> {
    const gl = this.gl
    const source = this.lastCleanTarget
    if (!gl || !source) return null

    const scale = Math.min(1, maxDim / Math.max(source.width, source.height))
    const w = Math.max(1, Math.round(source.width * scale))
    const h = Math.max(1, Math.round(source.height * scale))

    if (this.histTarget?.width !== w || this.histTarget.height !== h) {
      if (this.histTarget) deleteGlTarget(gl, this.histTarget)
      // RGBA8 so readPixels can use UNSIGNED_BYTE
      this.histTarget = createGlTarget(gl, w, h, "rgba8")
    }

    gl.bindVertexArray(this.vao)
    this.passCopy(source, this.histTarget)

    // Non-blocking readback: a plain readPixels would stall the main thread for the whole frame (gl-readback.ts).
    const pixels = await readPixelsAsync(gl, w, h, this.histTarget.fbo, { isDead: () => this.gl !== gl })
    return pixels ? new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, w, h) : null
  }

  /**
   * Reads the last clean render back as full-resolution RGBA float — the true
   * high-bit-depth source for 16-bit export. Returns null (caller falls back to
   * 8-bit) unless the float render target exists and this GL implementation
   * permits a readback: the drawing buffer is RGBA16F, so drivers report the
   * allowed read type as either FLOAT (read straight into Float32Array) or
   * HALF_FLOAT (read Uint16 and expand). Neither is guaranteed, hence the
   * null-and-fall-back contract. Rows are bottom-up (readPixels origin); the
   * encoders flip them. Call before `dispose()`.
   * @returns The float pixels, or null.
   */
  async readFloatRGBA(): Promise<{ data: Float32Array; width: number; height: number } | null> {
    const gl = this.gl
    const source = this.lastCleanTarget
    if (!gl || !source || !this.floatRenderable) return null
    const { width, height } = source
    const count = width * height * 4
    gl.bindFramebuffer(gl.FRAMEBUFFER, source.fbo)
    const readType = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) as number

    let data: Float32Array | null = null
    if (readType === gl.FLOAT) {
      data = new Float32Array(count)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, data)
    } else if (readType === gl.HALF_FLOAT) {
      const half = new Uint16Array(count)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.HALF_FLOAT, half)
      data = new Float32Array(count)
      for (let i = 0; i < count; i++) data[i] = halfToFloat(half[i])
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (!data || gl.getError() !== gl.NO_ERROR) return null
    return { data, width, height }
  }

  /**
   * WebGL2 canvas is readable directly (context is preserveDrawingBuffer).
   * @returns A bitmap of the canvas, or null without a context.
   */
  async snapshot(): Promise<ImageBitmap | null> {
    return this.gl ? createImageBitmap(this.canvas) : null
  }

  /**
   * Whether this renderer can produce a true high-bit-depth readback.
   * @returns True when float render targets exist.
   */
  supportsHighBitDepth(): boolean {
    return this.floatRenderable
  }

  /** Deletes every GL resource. */
  dispose(): void {
    const gl = this.gl
    if (!gl) return
    for (const entry of this.pool) deleteGlRenderSet(gl, entry.value)
    this.pool.length = 0
    this.set = null
    this.lastCleanTarget = null
    if (this.histTarget) {
      deleteGlTarget(gl, this.histTarget)
      this.histTarget = null
    }
    for (const { tex } of this.brushTexCache.values()) gl.deleteTexture(tex)
    this.brushTexCache.clear()
    for (const tex of this.aiMaskTex.values()) gl.deleteTexture(tex)
    this.aiMaskTex.clear()
    if (this.sourceTex) gl.deleteTexture(this.sourceTex)
    if (this.lutTex) gl.deleteTexture(this.lutTex)
    for (const program of this.programs.values()) gl.deleteProgram(program)
    this.programs.clear()
    this.gl = null
  }
}
