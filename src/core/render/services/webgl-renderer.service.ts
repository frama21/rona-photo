/**
 * WebGL2 multi-pass image pipeline (TDD §5.2/§5.3).
 * Pass order: GEOMETRY → ADJUST → per-mask → BLUR(half-res H+V) → FINISH → screen.
 * Falls back gracefully: callers should check `isAvailable` and use the CPU
 * renderer when WebGL2 is missing (TDD §14.1 GPU error strategy).
 */

import {
  coverScale,
  halfToFloat,
  isLinearImage,
  rasterizeBrushMask,
  readPixelsAsync,
  reupload,
  setLinearClamp,
  setMaskShapeUniforms,
  setPv2AdjustUniforms,
  setToneCurveUniforms,
  uploadSourceTexture,
  wheelTint
} from "../helpers"
import { whiteBalanceGains } from "@/core/color/helpers"
import { clamp } from "@/core/helpers"
import {
  COLOR_RANGES,
  createDefaultEditSettings,
  keepPhotoMatch,
  type EditSettings,
  type PhotoMatch
} from "@/shared/entities/edit-settings"
import { groupMasks, type BrushMask, type Mask, type MaskGroup } from "@/shared/entities/masks"
import {
  FRAG_ADJUST,
  FRAG_BLUR,
  FRAG_COPY,
  FRAG_COVERAGE,
  FRAG_FINISH,
  FRAG_GEOMETRY,
  FRAG_MASK,
  VERT_QUAD
} from "../constants"
import type { ParsedLUT, PoolEntry, Renderer, RenderOptions, RenderSet, Target } from "@/core/render/types"
import type { LinearImage, RawColor } from "@/core/color/types"
import { QUAD, SCRATCH_UNIT } from "@/core/render/constants"
import {
  acquireEntry,
  brushVersion,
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
  setGeometryUniforms,
  sharpenTerms,
  tileUniforms
} from "@/core/render/helpers"

export class RonaRenderer implements Renderer {
  readonly backend = "webgl2" as const
  private gl: WebGL2RenderingContext | null = null
  private readonly canvas: HTMLCanvasElement | OffscreenCanvas
  private readonly programs = new Map<string, WebGLProgram>()
  private readonly uniformCache = new Map<string, Map<string, WebGLUniformLocation | null>>()
  private readonly vao: WebGLVertexArrayObject | null = null
  private sourceTex: WebGLTexture | null = null
  private sourceWidth = 0
  private sourceHeight = 0
  /** Full-frame placement of the current render's target (`RenderOptions.tile`; identity for a normal render). */
  private tu = tileUniforms(null, 1, 1, true)
  /** Scale of the detail parameters for the current render (ADR-0049). */
  private detailScale = 1
  /** Output sharpening (percent) of the current render. */
  private outputSharpen = 0
  /** Target sets by canvas size, most recently used first (max 2: Develop alternates full and draft size). */
  private readonly pool: PoolEntry<RenderSet<Target>>[] = []
  /** The set of the current render's canvas size. */
  private set: RenderSet<Target> | null = null
  /** Bumped on every source texture change (`setImage`, camera-match re-upload): part of the geometry cache key. */
  private sourceVersion = 0
  /** Render counter: a coverage cache slot used this frame is never evicted in it. */
  private frame = 0
  private lutTex: WebGLTexture | null = null
  private lutEnabled = false
  private readonly brushTexCache = new Map<string, { tex: WebGLTexture; version: string }>()
  /** AI mask bitmaps registered from outside (Phase 3), keyed by mask id. */
  /** Upload generation per AI mask id (cache key: a re-upload is a new texture). */
  private readonly aiGen = new Map<string, number>()
  private genCounter = 0
  private readonly aiMaskTex = new Map<string, WebGLTexture>()
  private readonly floatRenderable: boolean = false
  /** Camera colour of a PV2 linear source (null: display-referred source). */
  private linearColor: RawColor | null = null
  /** A linear source drawn as 8-bit (no float targets), and the camera match its texture was rendered with. */
  private displayLinear: LinearImage | null = null
  private displayMatch: PhotoMatch | undefined
  /**
   * Last rendered image WITHOUT the red mask-overlay tint. The histogram must
   * read this, never the canvas — the canvas may carry the overlay, which
   * would make the histogram jump while painting a mask that changes nothing.
   */
  private lastCleanTarget: Target | null = null
  /** Small RGBA8 target used to read pixels back for the histogram. */
  private histTarget: Target | null = null

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    this.canvas = canvas
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false
    }) as WebGL2RenderingContext | null
    if (!gl) return
    this.gl = gl
    this.floatRenderable = !!gl.getExtension("EXT_color_buffer_float")

    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.vao = vao
  }

  get isAvailable(): boolean {
    return this.gl !== null
  }

  // ------------------------------------------------------------------ setup

  /**
   * Uploads the photo as the source texture.
   * @param source - The decoded photo.
   */
  setImage(source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage): void {
    const gl = this.gl
    if (!gl) return
    if (this.sourceTex) gl.deleteTexture(this.sourceTex)
    this.sourceTex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTex)
    // No UNPACK_FLIP_Y: it is ignored for ImageBitmap sources, so the geometry pass flips y at sample time instead
    // (keeps ImageBitmap and canvas uploads consistent).
    this.linearColor = uploadSourceTexture(gl, source, this.floatRenderable)
    // No float targets: the 8-bit rendering must carry the photo's camera look (ADR-0032); `render` re-uploads it.
    this.displayLinear = isLinearImage(source) && !this.floatRenderable ? source : null
    this.displayMatch = undefined
    this.sourceVersion++
    this.sourceWidth = source.width
    this.sourceHeight = source.height
  }

  /**
   * Registers a rasterized AI mask (Phase 3). The source is drawn into a
   * canvas before upload so UNPACK_FLIP_Y applies consistently (it is
   * ignored for ImageBitmap sources).
   * @param maskId - The mask id.
   * @param source - The coverage bitmap, or null to remove it.
   */
  setMaskBitmap(maskId: string, source: ImageBitmap | OffscreenCanvas | null): void {
    const gl = this.gl
    if (!gl) return
    const existing = this.aiMaskTex.get(maskId)
    if (existing) {
      gl.deleteTexture(existing)
      this.aiMaskTex.delete(maskId)
    }
    if (!source) return

    const canvas = new OffscreenCanvas(source.width, source.height)
    canvas.getContext("2d")!.drawImage(source, 0, 0)

    const tex = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    setLinearClamp(gl)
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
    const gl = this.gl
    if (!gl) return
    if (this.lutTex) {
      gl.deleteTexture(this.lutTex)
      this.lutTex = null
    }
    this.lutEnabled = false
    if (!lut) return
    const tex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_3D, tex)
    // RGB8 rows are size*3 bytes (51/99/195 for the usual 17/33/65-point LUTs), not a multiple of the default
    // UNPACK_ALIGNMENT of 4: without this the upload is invalid and the LUT renders near-black.
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, lut.size, lut.size, lut.size, 0, gl.RGB, gl.UNSIGNED_BYTE, lut.data)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)
    this.lutTex = tex
    this.lutEnabled = true
  }

  // -------------------------------------------------------------- internals

  /**
   * Compiles and links a program once, then serves it from cache.
   * @param name - Cache key.
   * @param fragSrc - Fragment shader source.
   * @returns The program.
   */
  private getProgram(name: string, fragSrc: string): WebGLProgram {
    const gl = this.gl!
    const cached = this.programs.get(name)
    if (cached) return cached

    /**
     * Compiles one shader, throwing with the info log on failure.
     * @param type - VERTEX_SHADER or FRAGMENT_SHADER.
     * @param src - The GLSL source.
     * @returns The shader.
     */
    const compile = (type: number, src: string): WebGLShader => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(shader)
        gl.deleteShader(shader)
        throw new Error(`Shader "${name}" compile error: ${info}`)
      }
      return shader
    }

    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT_QUAD))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragSrc))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Program "${name}" link error: ${gl.getProgramInfoLog(program)}`)
    }
    this.programs.set(name, program)
    this.uniformCache.set(name, new Map())
    return program
  }

  /**
   * A uniform location, cached per program.
   * @param name - The program's cache key.
   * @param uniform - The uniform name.
   * @returns The location, or null when unused.
   */
  private loc(name: string, uniform: string): WebGLUniformLocation | null {
    const cache = this.uniformCache.get(name)!
    if (!cache.has(uniform)) {
      cache.set(uniform, this.gl!.getUniformLocation(this.programs.get(name)!, uniform))
    }
    return cache.get(uniform)!
  }

  /**
   * Binds a target (or the canvas) as the draw destination.
   * @param target - The target, or null for the canvas.
   */
  private drawTo(target: Target | null): void {
    const gl = this.gl!
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
      gl.viewport(0, 0, target.width, target.height)
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /**
   * Binds a texture to a texture unit.
   * @param unit - The texture unit.
   * @param tex - The texture.
   * @param target - The texture target (2D by default).
   */
  private bindTex(unit: number, tex: WebGLTexture | null, target = 0x0de1 /* TEXTURE_2D */): void {
    const gl = this.gl!
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(target, tex)
  }

  /**
   * A brush mask's coverage texture, re-rasterised only when its strokes change.
   * @param mask - The brush mask.
   * @returns The texture.
   */
  private getBrushTexture(mask: BrushMask): WebGLTexture {
    const gl = this.gl!
    const version = brushVersion(mask)
    const cached = this.brushTexCache.get(mask.id)
    if (cached?.version === version) return cached.tex

    const w = 1024
    const h = Math.max(1, Math.round((this.tu.srcSize[1] / Math.max(this.tu.srcSize[0], 1)) * 1024))
    const canvas = rasterizeBrushMask(mask, w, h)
    const tex = cached?.tex ?? gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, canvas)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    setLinearClamp(gl)
    this.brushTexCache.set(mask.id, { tex, version })
    return tex
  }

  // ----------------------------------------------------------------- passes

  /**
   * Geometry pass: crop, rotation, keystone, distortion and chromatic aberration.
   * @param settings - The develop settings.
   * @param target - The destination.
   * @param applyCrop - Whether to apply the crop.
   * @param cover - The covering zoom (`coverScale`).
   */
  private passGeometry(settings: EditSettings, target: Target, applyCrop: boolean, cover: number): void {
    const gl = this.gl!
    const name = "geometry"
    gl.useProgram(this.getProgram(name, FRAG_GEOMETRY))
    this.bindTex(0, this.sourceTex)
    gl.uniform1i(this.loc(name, "uSource"), 0)
    setGeometryUniforms(gl, u => this.loc(name, u), settings, applyCrop, this.tu, cover)
    this.drawTo(target)
  }

  /**
   * Global adjustment pass: white balance, tone, HSL, grading, dehaze, B&W and LUT.
   * @param settings - The develop settings.
   * @param source - The input.
   * @param target - The destination.
   */
  private passAdjust(settings: EditSettings, source: Target, target: Target): void {
    const gl = this.gl!
    const name = "adjust"
    gl.useProgram(this.getProgram(name, FRAG_ADJUST))
    this.bindTex(0, source.texture)
    gl.uniform1i(this.loc(name, "uSource"), 0)

    const gains = whiteBalanceGains(settings.temp, settings.tint)
    gl.uniform3f(this.loc(name, "uWBGains"), gains[0], gains[1], gains[2])
    const baseline = setPv2AdjustUniforms(gl, u => this.loc(name, u), this.linearColor, settings)
    gl.uniform1f(this.loc(name, "uExposure"), settings.exposure + baseline)
    gl.uniform1f(this.loc(name, "uContrast"), this.linearColor ? 0 : settings.contrast / 100)
    gl.uniform1f(this.loc(name, "uHighlights"), this.linearColor ? 0 : settings.highlights / 100)
    gl.uniform1f(this.loc(name, "uShadows"), this.linearColor ? 0 : settings.shadows / 100)
    gl.uniform1f(this.loc(name, "uWhites"), this.linearColor ? 0 : settings.whites / 100)
    gl.uniform1f(this.loc(name, "uBlacks"), this.linearColor ? 0 : settings.blacks / 100)
    gl.uniform1f(this.loc(name, "uVibrance"), settings.vibrance / 100)
    gl.uniform1f(this.loc(name, "uSaturation"), settings.saturation / 100)
    gl.uniform1f(this.loc(name, "uDehaze"), settings.dehaze / 100)
    gl.uniform1i(this.loc(name, "uMonochrome"), settings.monochrome ? 1 : 0)
    setToneCurveUniforms(gl, u => this.loc(name, u), settings)

    const hslFlat = new Float32Array(24)
    COLOR_RANGES.forEach((range, i) => {
      const a = settings.hsl[range]
      hslFlat[i * 3] = a.hue / 100
      hslFlat[i * 3 + 1] = a.sat / 100
      hslFlat[i * 3 + 2] = a.lum / 100
    })
    gl.uniform3fv(this.loc(name, "uHSL"), hslFlat)

    const cg = settings.colorGrading
    gl.uniform3f(this.loc(name, "uGradeShadows"), ...wheelTint(cg.shadows))
    gl.uniform3f(this.loc(name, "uGradeMidtones"), ...wheelTint(cg.midtones))
    gl.uniform3f(this.loc(name, "uGradeHighlights"), ...wheelTint(cg.highlights))
    gl.uniform3f(this.loc(name, "uGradeLum"), cg.shadows.lum / 100, cg.midtones.lum / 100, cg.highlights.lum / 100)
    gl.uniform4f(this.loc(name, "uGradeGlobal"), ...wheelTint(cg.global), cg.global.lum / 100)
    gl.uniform1f(this.loc(name, "uGradeBlending"), cg.blending / 100)
    gl.uniform1f(this.loc(name, "uGradeBalance"), cg.balance / 100)

    const lutOn = this.lutEnabled && settings.lut.enabled && this.lutTex !== null
    gl.uniform1i(this.loc(name, "uLutEnabled"), lutOn ? 1 : 0)
    gl.uniform1f(this.loc(name, "uLutIntensity"), settings.lut.intensity / 100)
    this.bindTex(2, lutOn ? this.lutTex : null, gl.TEXTURE_3D)
    gl.uniform1i(this.loc(name, "uLut"), 2)

    this.drawTo(target)
  }

  /**
   * Resolves a mask's coverage texture (brush raster / AI bitmap), or null.
   * @param mask - The mask.
   * @returns The texture, or null for shape masks.
   */
  private maskTextureFor(mask: Mask): WebGLTexture | null {
    if (mask.kind === "brush") return this.getBrushTexture(mask)
    if (mask.kind.startsWith("ai-")) return this.aiMaskTex.get(mask.id) ?? null
    return null
  }

  /**
   * Folds one component's coverage into prevCov via combineMode → target.
   * @param mask - The component mask.
   * @param prevCov - Coverage so far.
   * @param target - The destination.
   * @param combineMode - Shader code of the combine mode.
   */
  private passCoverage(mask: Mask, prevCov: Target, target: Target, combineMode: number): void {
    const gl = this.gl!
    const name = "coverage"
    const maskTexture = this.maskTextureFor(mask) // resolve FIRST (uploads touch active unit)
    gl.useProgram(this.getProgram(name, FRAG_COVERAGE))
    this.bindTex(0, prevCov.texture)
    gl.uniform1i(this.loc(name, "uPrevCoverage"), 0)
    this.bindTex(1, maskTexture)
    gl.uniform1i(this.loc(name, "uMaskTex"), 1)
    gl.uniform1i(this.loc(name, "uCombineMode"), combineMode)
    setMaskShapeUniforms(this.gl!, u => this.loc(name, u), mask, this.tu, this.detailScale)
    this.drawTo(target)
  }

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

  /**
   * Applies a group's base adjustments through its prebaked coverage texture.
   * @param base - The group's base mask.
   * @param coverage - The group's coverage.
   * @param source - The input.
   * @param target - The destination, or null for the canvas.
   * @param overlayOnly - Draw only the red mask overlay.
   */
  private passMaskApply(
    base: Mask,
    coverage: Target,
    source: Target,
    target: Target | null,
    overlayOnly: boolean
  ): void {
    const gl = this.gl!
    const name = "mask"
    gl.useProgram(this.getProgram(name, FRAG_MASK))
    this.bindTex(0, source.texture)
    gl.uniform1i(this.loc(name, "uSource"), 0)
    this.bindTex(1, coverage.texture)
    gl.uniform1i(this.loc(name, "uMaskTex"), 1)
    gl.uniform1i(this.loc(name, "uMaskKind"), 3) // prebaked coverage (skip refine/invert/density)
    gl.uniform1i(this.loc(name, "uInvert"), 0)
    gl.uniform1f(this.loc(name, "uDensity"), 1)
    gl.uniform1i(this.loc(name, "uShowOverlay"), overlayOnly ? 1 : 0)

    const a = base.adjustments
    gl.uniform1f(this.loc(name, "uExposure"), a.exposure)
    gl.uniform1f(this.loc(name, "uContrast"), a.contrast / 100)
    gl.uniform1f(this.loc(name, "uHighlights"), a.highlights / 100)
    gl.uniform1f(this.loc(name, "uShadows"), a.shadows / 100)
    gl.uniform1f(this.loc(name, "uWhites"), a.whites / 100)
    gl.uniform1f(this.loc(name, "uBlacks"), a.blacks / 100)
    gl.uniform1f(this.loc(name, "uTemp"), a.temp / 100)
    gl.uniform1f(this.loc(name, "uTint"), a.tint / 100)
    gl.uniform1f(this.loc(name, "uSaturation"), a.saturation / 100)
    gl.uniform1f(this.loc(name, "uClarity"), a.clarity / 100)

    this.drawTo(target)
  }

  /**
   * Straight blit of a target to another target (or the screen).
   * @param source - The input.
   * @param target - The destination, or null for the canvas.
   */
  private passCopy(source: Target, target: Target | null): void {
    const gl = this.gl!
    const name = "copy"
    gl.useProgram(this.getProgram(name, FRAG_COPY))
    this.bindTex(0, source.texture)
    gl.uniform1i(this.loc(name, "uSource"), 0)
    gl.uniform1i(this.loc(name, "uFlipY"), 0)
    this.drawTo(target)
  }

  /**
   * Separable half-resolution Gaussian blur (for clarity and noise reduction).
   * @param source - The input.
   * @returns The blurred target.
   */
  private passBlur(source: Target): Target {
    const gl = this.gl!
    const name = "blur"
    const [bA, bB] = this.set!.blurTargets
    gl.useProgram(this.getProgram(name, FRAG_BLUR))
    // Horizontal (downsample into half-res)
    this.bindTex(0, source.texture)
    gl.uniform1i(this.loc(name, "uSource"), 0)
    gl.uniform2f(this.loc(name, "uDirection"), 1 / bA.width, 0)
    gl.uniform1f(this.loc(name, "uScale"), this.detailScale)
    this.drawTo(bA)
    // Vertical
    this.bindTex(0, bA.texture)
    gl.uniform2f(this.loc(name, "uDirection"), 0, 1 / bA.height)
    this.drawTo(bB)
    return bB
  }

  /**
   * Finish pass: clarity, sharpening, noise reduction, vignette and grain.
   * @param settings - The develop settings.
   * @param source - The input.
   * @param blur - The blurred input.
   * @param target - The destination, or null for the canvas.
   * @param grainSeed - Seed for the grain pattern.
   */
  private passFinish(
    settings: EditSettings,
    source: Target,
    blur: Target,
    target: Target | null,
    grainSeed: number
  ): void {
    const gl = this.gl!
    const name = "finish"
    gl.useProgram(this.getProgram(name, FRAG_FINISH))
    this.bindTex(0, source.texture)
    gl.uniform1i(this.loc(name, "uSource"), 0)
    this.bindTex(1, blur.texture)
    gl.uniform1i(this.loc(name, "uBlur"), 1)
    gl.uniform2f(this.loc(name, "uTexel"), 1 / source.width, 1 / source.height)
    gl.uniform1f(this.loc(name, "uClarity"), settings.clarity / 100)
    const sharp = sharpenTerms(settings.sharpening, this.detailScale, this.outputSharpen)
    gl.uniform1f(this.loc(name, "uSharpenAmount"), sharp.amount)
    gl.uniform1f(this.loc(name, "uSharpenRadius"), sharp.radius)
    gl.uniform1f(this.loc(name, "uOutSharpen"), sharp.outAmount)
    gl.uniform1f(this.loc(name, "uOutRadius"), sharp.outRadius)
    gl.uniform1f(this.loc(name, "uDetailScale"), this.detailScale)
    gl.uniform1f(this.loc(name, "uSharpenDetail"), settings.sharpening.detail / 100)
    gl.uniform1f(this.loc(name, "uSharpenMasking"), settings.sharpening.masking / 100)
    gl.uniform1f(this.loc(name, "uNRLum"), settings.noiseReduction.luminance / 100)
    gl.uniform1f(this.loc(name, "uNRLumDetail"), settings.noiseReduction.luminanceDetail / 100)
    gl.uniform1f(this.loc(name, "uNRLumContrast"), settings.noiseReduction.luminanceContrast / 100)
    gl.uniform1f(this.loc(name, "uNRColor"), settings.noiseReduction.color / 100)
    gl.uniform1f(this.loc(name, "uNRColorDetail"), settings.noiseReduction.colorDetail / 100)
    gl.uniform4f(
      this.loc(name, "uVignette"),
      settings.vignette.amount / 100,
      settings.vignette.midpoint / 100,
      settings.vignette.feather / 100,
      clamp(settings.vignette.roundness / 100, -1, 1)
    )
    gl.uniform3f(
      this.loc(name, "uGrain"),
      settings.grain.amount / 100,
      settings.grain.size / 100,
      settings.grain.roughness / 100
    )
    gl.uniform1f(this.loc(name, "uGrainSeed"), grainSeed)
    const tu = this.tu
    gl.uniform1f(this.loc(name, "uAspect"), tu.outputWidth / Math.max(tu.outputHeight, 1))
    gl.uniform4f(this.loc(name, "uTile"), ...tu.tile)
    gl.uniform1i(this.loc(name, "uFlipY"), 0)
    this.drawTo(target)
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
    const match = settings.cameraProfile.match
    if (this.displayLinear && match !== this.displayMatch) {
      reupload(gl, this.sourceTex, this.displayLinear, match)
      this.sourceVersion++
      this.displayMatch = match
    }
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
    let current = t1
    let spare = t2
    for (const group of groups) {
      if (!group.base.enabled) continue
      // AI masks render once their bitmap has been registered (Phase 3)
      if (group.base.kind.startsWith("ai-") && !this.aiMaskTex.has(group.base.id)) continue
      const coverage = this.buildGroupCoverage(group)
      this.passMaskApply(group.base, coverage, current, spare, false)
      ;[current, spare] = [spare, current]
    }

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
