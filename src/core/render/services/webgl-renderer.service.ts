/**
 * WebGL2 multi-pass image pipeline (TDD §5.2/§5.3).
 * Pass order: GEOMETRY → ADJUST → per-mask → BLUR(half-res H+V) → FINISH → screen.
 * Falls back gracefully: callers should check `isAvailable` and use the CPU
 * renderer when WebGL2 is missing (TDD §14.1 GPU error strategy).
 */

import { coverScale } from "../helpers/cover-scale.helper"
import { readPixelsAsync } from "../helpers/gl-readback.helper"
import { setLinearClamp, setPv2AdjustUniforms, uploadSourceTexture } from "../helpers/gl-texture.helper"
import { isLinearImage } from "../helpers/pv2-input.helper"
import { whiteBalanceGains, hslToRgb } from "@/core/color/helpers/conversions.helper"
import { degToRad, clamp } from "@/core/helpers"
import {
  COLOR_RANGES,
  createDefaultEditSettings,
  keepPhotoMatch,
  type EditSettings,
  type PhotoMatch
} from "@/shared/entities/edit-settings"
import { groupMasks, combineModeOf, type BrushMask, type Mask, type MaskGroup } from "@/shared/entities/masks"
import {
  VERT_QUAD,
  FRAG_GEOMETRY,
  FRAG_ADJUST,
  FRAG_MASK,
  FRAG_COVERAGE,
  FRAG_BLUR,
  FRAG_FINISH,
  FRAG_COPY
} from "../constants/shaders.constant"
import { rasterizeBrushMask } from "../helpers/brush-raster.helper"
import type { ParsedLUT } from "@/core/render/types/lut.types"
import type { Renderer, RenderOptions } from "@/core/render/types/renderer.types"
import type { Target } from "@/core/render/types/webgl-renderer.types"
import type { LinearImage, RawColor } from "@/core/color/types/raw-color.types"
import { COMBINE_CODES, QUAD, SCRATCH_UNIT } from "@/core/render/constants/webgl-renderer.constant"
import { tileUniforms } from "@/core/render/helpers/tile-uniforms.helper"

/**
 * CombineMode → the FRAG_COVERAGE `uCombineMode` int.
 * @param mode - The combine mode.
 * @returns The shader's integer code.
 */
function combineCode(mode: string): number {
  return Object.hasOwn(COMBINE_CODES, mode) ? COMBINE_CODES[mode] : 0
}

/**
 * IEEE-754 half-precision (uint16 bits) → float32, for HALF_FLOAT readbacks.
 * @param h - The half-float bits.
 * @returns The float value.
 */
function halfToFloat(h: number): number {
  const sign = (h & 0x8000) >> 15
  const exponent = (h & 0x7c00) >> 10
  const fraction = h & 0x03ff
  let value: number
  if (exponent === 0) {
    value = fraction / 1024 / 16384 // subnormal: 2^-24 scale
  } else if (exponent === 0x1f) {
    value = fraction ? Number.NaN : Infinity
  } else {
    value = (1 + fraction / 1024) * Math.pow(2, exponent - 15)
  }
  return sign ? -value : value
}

export class LumenRenderer implements Renderer {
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
  private targets: Target[] = []
  private blurTargets: Target[] = []
  /** Two ping-pong targets that accumulate a mask group's combined coverage. */
  private coverageTargets: Target[] = []
  private lutTex: WebGLTexture | null = null
  private lutEnabled = false
  private readonly brushTexCache = new Map<string, { tex: WebGLTexture; version: string }>()
  /** AI mask bitmaps registered from outside (Phase 3), keyed by mask id. */
  private readonly aiMaskTex = new Map<string, WebGLTexture>()
  private readonly floatRenderable: boolean = false
  /** Camera colour of a PV2 linear source (null: display-referred source). */
  private linearColor: RawColor | null = null
  /** A linear source drawn as 8-bit (no float targets), and the camera match its texture was rendered with. */
  private displayLinear: LinearImage | null = null
  private displayMatch: PhotoMatch | undefined = undefined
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
    // No UNPACK_FLIP_Y here: it is ignored for ImageBitmap sources anyway, so
    // the geometry pass flips the y coordinate at sample time instead — this
    // keeps ImageBitmap and canvas (retouched) uploads consistent.
    this.linearColor = uploadSourceTexture(gl, source, this.floatRenderable)
    // Without float targets a linear source is uploaded as its 8-bit rendering, which must carry the photo's camera
    // look (ADR-0032): kept, and uploaded again in `render` once the settings' match is known or changes.
    this.displayLinear = isLinearImage(source) && !this.floatRenderable ? source : null
    this.displayMatch = undefined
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
   * Creates a render target (texture + framebuffer).
   * @param width - Width in pixels.
   * @param height - Height in pixels.
   * @param float16 - Use a half-float texture.
   * @returns The target.
   */
  private createTarget(width: number, height: number, float16: boolean): Target {
    const gl = this.gl!
    const texture = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      float16 && this.floatRenderable ? gl.RGBA16F : gl.RGBA8,
      width,
      height,
      0,
      gl.RGBA,
      float16 && this.floatRenderable ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null
    )
    setLinearClamp(gl)
    const fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    return { texture, fbo, width, height }
  }

  /**
   * (Re)creates the ping-pong, blur and coverage targets when the size changes.
   * @param width - Width in pixels.
   * @param height - Height in pixels.
   */
  private ensureTargets(width: number, height: number): void {
    const gl = this.gl!
    if (this.targets.length > 0 && this.targets[0].width === width && this.targets[0].height === height) {
      return
    }
    for (const t of [...this.targets, ...this.blurTargets, ...this.coverageTargets]) {
      gl.deleteTexture(t.texture)
      gl.deleteFramebuffer(t.fbo)
    }
    this.lastCleanTarget = null // points into the pool we just deleted
    // Texture pooling: 3 full-res ping-pong targets + 2 half-res blur targets (TDD §9.1)
    this.targets = [0, 1, 2].map(() => this.createTarget(width, height, true))
    const bw = Math.max(1, Math.round(width / 2))
    const bh = Math.max(1, Math.round(height / 2))
    this.blurTargets = [0, 1].map(() => this.createTarget(bw, bh, false))
    // Full-res float16 coverage targets keep smooth gradient masks band-free.
    this.coverageTargets = [0, 1].map(() => this.createTarget(width, height, true))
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
    const version = `${mask.strokes.length}:${JSON.stringify(mask.strokes.at(-1)?.points.at(-1) ?? 0)}:${mask.strokes.reduce((n, s) => n + s.points.length, 0)}`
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
   */
  private passGeometry(settings: EditSettings, target: Target, applyCrop: boolean): void {
    const gl = this.gl!
    const name = "geometry"
    gl.useProgram(this.getProgram(name, FRAG_GEOMETRY))
    this.bindTex(0, this.sourceTex)
    gl.uniform1i(this.loc(name, "uSource"), 0)

    const g = settings.geometry
    const c = settings.crop
    const useCrop = applyCrop && c.enabled
    const rect = useCrop ? c.rect : { x: 0, y: 0, width: 1, height: 1 }
    gl.uniform4f(this.loc(name, "uCropRect"), rect.x, rect.y, rect.width, rect.height)
    const totalAngle = g.rotate + (useCrop ? c.angle : 0)
    gl.uniform1f(this.loc(name, "uAngle"), degToRad(totalAngle))
    gl.uniform2f(this.loc(name, "uFlip"), g.flipH ? -1 : 1, g.flipV ? -1 : 1)
    gl.uniform1i(this.loc(name, "uRotate90"), g.rotate90 / 90)
    gl.uniform2f(this.loc(name, "uPerspective"), g.vertical / 100, g.horizontal / 100)
    gl.uniform2f(this.loc(name, "uOffset"), g.xOffset / 100, -g.yOffset / 100)
    const tu0 = this.tu
    const cover = coverScale(settings, tu0.srcSize[0] / Math.max(tu0.srcSize[1], 1), applyCrop)
    gl.uniform1f(this.loc(name, "uScale"), (g.scale / 100) * cover)
    gl.uniform1f(this.loc(name, "uAspectSqueeze"), g.aspect / 100)
    // Optics switches gate their corrections: when a switch is off we feed the
    // identity value (0) rather than skipping the pass, so the geometry work
    // (crop/rotate/perspective) still runs.
    const lens = settings.lensProfile
    gl.uniform1f(this.loc(name, "uDistortion"), lens.enabled ? lens.distortion / 100 : 0)
    gl.uniform2f(this.loc(name, "uCA"), lens.enabled ? lens.caRed / 100 : 0, lens.enabled ? lens.caBlue / 100 : 0)
    gl.uniform2f(
      this.loc(name, "uLensVignette"),
      lens.enabled ? lens.vignetteAmount / 100 : 0,
      clamp(lens.vignetteMidpoint / 100, 0, 1)
    )
    const defringe = settings.defringe
    gl.uniform1f(this.loc(name, "uDefringeAmount"), defringe.enabled ? clamp(defringe.amount / 100, 0, 1) : 0)
    const tu = this.tu
    gl.uniform1f(this.loc(name, "uSrcAspect"), tu.srcSize[0] / Math.max(tu.srcSize[1], 1))
    gl.uniform4f(this.loc(name, "uTile"), ...tu.tile)
    gl.uniform4f(this.loc(name, "uSrcRegion"), ...tu.srcRegion)
    gl.uniform2f(this.loc(name, "uSrcSize"), ...tu.srcSize)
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

    const hslFlat = new Float32Array(24)
    COLOR_RANGES.forEach((range, i) => {
      const a = settings.hsl[range]
      hslFlat[i * 3] = a.hue / 100
      hslFlat[i * 3 + 1] = a.sat / 100
      hslFlat[i * 3 + 2] = a.lum / 100
    })
    gl.uniform3fv(this.loc(name, "uHSL"), hslFlat)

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
    const cg = settings.colorGrading
    gl.uniform3f(this.loc(name, "uGradeShadows"), ...wheelTint(cg.shadows))
    gl.uniform3f(this.loc(name, "uGradeMidtones"), ...wheelTint(cg.midtones))
    gl.uniform3f(this.loc(name, "uGradeHighlights"), ...wheelTint(cg.highlights))
    gl.uniform3f(this.loc(name, "uGradeLum"), cg.shadows.lum / 100, cg.midtones.lum / 100, cg.highlights.lum / 100)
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
   * Binds the shape + refine uniforms shared by the coverage and mask programs.
   * @param name - The program's cache key.
   * @param mask - The mask.
   */
  private setShapeUniforms(name: string, mask: Mask): void {
    const gl = this.gl!
    let kind = 0 // texture-driven (brush + AI masks)
    if (mask.kind === "linear") kind = 1
    else if (mask.kind === "radial") kind = 2
    gl.uniform1i(this.loc(name, "uMaskKind"), kind)
    gl.uniform1i(this.loc(name, "uInvert"), mask.invert ? 1 : 0)
    gl.uniform1f(this.loc(name, "uDensity"), mask.density / 100)
    gl.uniform1f(this.loc(name, "uRefineExpand"), (mask.refineExpand ?? 0) / 100)
    gl.uniform1f(this.loc(name, "uRefineSmooth"), (mask.refineSmooth ?? 0) / 100)
    // Shapes, refine radius and aspect are in full-frame units, even when the target is one tile.
    const tu = this.tu
    gl.uniform2f(this.loc(name, "uMaskTexel"), 1 / tu.outputWidth, 1 / tu.outputHeight)
    gl.uniform4f(this.loc(name, "uTile"), ...tu.tile)
    if (mask.kind === "linear") {
      gl.uniform4f(this.loc(name, "uLinear"), mask.x0, 1 - mask.y0, mask.x1, 1 - mask.y1)
    } else {
      gl.uniform4f(this.loc(name, "uLinear"), 0, 0, 0, 1)
    }
    if (mask.kind === "radial") {
      gl.uniform4f(this.loc(name, "uRadial"), mask.cx, 1 - mask.cy, mask.rx, mask.ry)
      // The 1 - mask.cy above mirrors Y (WebGL's fragment-shader v-space is
      // bottom-up); negate the angle to match, so a positive mask.angle spins
      // the same direction here as it does in WebGPU and the SVG gizmo, both
      // of which operate in un-flipped mask space.
      gl.uniform2f(this.loc(name, "uRadialParams"), degToRad(-mask.angle), mask.feather / 100)
    } else {
      gl.uniform4f(this.loc(name, "uRadial"), 0.5, 0.5, 0.3, 0.3)
      gl.uniform2f(this.loc(name, "uRadialParams"), 0, 0.5)
    }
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
    this.setShapeUniforms(name, mask)
    this.drawTo(target)
  }

  /**
   * Renders a mask group's combined coverage into a coverage target.
   * @param group - The mask group.
   * @returns The target holding the coverage.
   */
  private buildGroupCoverage(group: MaskGroup): Target {
    let cur = this.coverageTargets[0]
    let alt = this.coverageTargets[1]
    this.passCoverage(group.base, alt, cur, 0) // base starts the group ("new")
    for (const component of group.components) {
      if (!component.enabled) continue
      if (component.kind.startsWith("ai-") && !this.aiMaskTex.has(component.id)) continue
      this.passCoverage(component, cur, alt, combineCode(combineModeOf(component)))
      ;[cur, alt] = [alt, cur]
    }
    return cur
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
    const [bA, bB] = this.blurTargets
    gl.useProgram(this.getProgram(name, FRAG_BLUR))
    // Horizontal (downsample into half-res)
    this.bindTex(0, source.texture)
    gl.uniform1i(this.loc(name, "uSource"), 0)
    gl.uniform2f(this.loc(name, "uDirection"), 1 / bA.width, 0)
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
    gl.uniform1f(this.loc(name, "uSharpenAmount"), settings.sharpening.amount / 100)
    gl.uniform1f(this.loc(name, "uSharpenRadius"), settings.sharpening.radius)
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
      gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTex)
      uploadSourceTexture(gl, this.displayLinear, false, match)
      this.displayMatch = match
    }
    this.tu = tileUniforms(opts.tile ?? null, width, height, true, this.sourceWidth, this.sourceHeight)
    this.ensureTargets(width, height)
    gl.bindVertexArray(this.vao)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)

    const [t0, t1, t2] = this.targets

    this.passGeometry(settings, t0, opts.applyCrop)

    if (opts.showOriginal) {
      // PV2: the as-shot rendering in the photo's own camera look (ADR-0032), not raw camera data and not the bundled
      // profile: "before" is the photo as it was opened, unedited.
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
      if (this.histTarget) {
        gl.deleteTexture(this.histTarget.texture)
        gl.deleteFramebuffer(this.histTarget.fbo)
      }
      // RGBA8 so readPixels can use UNSIGNED_BYTE
      this.histTarget = this.createTarget(w, h, false)
    }

    gl.bindVertexArray(this.vao)
    this.passCopy(source, this.histTarget)

    // Non-blocking readback: a plain readPixels would stall the main thread for the whole frame (gl-readback.ts).
    const pixels = await readPixelsAsync(gl, w, h, this.histTarget.fbo, { isDead: () => this.gl !== gl })
    return pixels ? new ImageData(pixels, w, h) : null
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
    for (const t of [...this.targets, ...this.blurTargets, ...this.coverageTargets]) {
      gl.deleteTexture(t.texture)
      gl.deleteFramebuffer(t.fbo)
    }
    this.targets = []
    this.blurTargets = []
    this.coverageTargets = []
    this.lastCleanTarget = null
    if (this.histTarget) {
      gl.deleteTexture(this.histTarget.texture)
      gl.deleteFramebuffer(this.histTarget.fbo)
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
