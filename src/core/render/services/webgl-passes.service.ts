/**
 * The draw passes of the WebGL2 pipeline and the programs they run: GEOMETRY, ADJUST, coverage, mask apply, BLUR,
 * FINISH and the plain copy.
 */

import {
  createGlProgram,
  setGeometryUniforms,
  setGlAdjustUniforms,
  setGlFinishUniforms,
  setMaskShapeUniforms
} from "../helpers"
import type { EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import {
  FRAG_ADJUST,
  FRAG_BLUR,
  FRAG_COPY,
  FRAG_COVERAGE,
  FRAG_FINISH,
  FRAG_GEOMETRY,
  FRAG_MASK
} from "../constants"
import type { RenderSet, Target } from "@/core/render/types"
import { WebGLResources } from "./webgl-resources.service"

export class WebGLPasses extends WebGLResources {
  protected readonly programs = new Map<string, WebGLProgram>()
  protected readonly uniformCache = new Map<string, Map<string, WebGLUniformLocation | null>>()
  /** Output sharpening (percent) of the current render. */
  protected outputSharpen = 0
  /** The set of the current render's canvas size. */
  protected set: RenderSet<Target> | null = null

  /**
   * Compiles and links a program once, then serves it from cache.
   * @param name - Cache key.
   * @param fragSrc - Fragment shader source.
   * @returns The program.
   */
  private getProgram(name: string, fragSrc: string): WebGLProgram {
    const cached = this.programs.get(name)
    if (cached) return cached
    const program = createGlProgram(this.gl!, name, fragSrc)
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

  // ----------------------------------------------------------------- passes

  /**
   * Geometry pass: crop, rotation, keystone, distortion and chromatic aberration.
   * @param settings - The develop settings.
   * @param target - The destination.
   * @param applyCrop - Whether to apply the crop.
   * @param cover - The covering zoom (`coverScale`).
   */
  protected passGeometry(settings: EditSettings, target: Target, applyCrop: boolean, cover: number): void {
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
  protected passAdjust(settings: EditSettings, source: Target, target: Target): void {
    const gl = this.gl!
    const name = "adjust"
    gl.useProgram(this.getProgram(name, FRAG_ADJUST))
    this.bindTex(0, source.texture)
    gl.uniform1i(this.loc(name, "uSource"), 0)

    /**
     * The adjust program's uniform locations.
     * @param u - The uniform name.
     * @returns The location, or null when unused.
     */
    const loc = (u: string): WebGLUniformLocation | null => this.loc(name, u)
    setGlAdjustUniforms(gl, loc, this.linearColor, settings)

    const lutOn = this.lutEnabled && settings.lut.enabled && this.lutTex !== null
    gl.uniform1i(this.loc(name, "uLutEnabled"), lutOn ? 1 : 0)
    gl.uniform1f(this.loc(name, "uLutIntensity"), settings.lut.intensity / 100)
    this.bindTex(2, lutOn ? this.lutTex : null, gl.TEXTURE_3D)
    gl.uniform1i(this.loc(name, "uLut"), 2)

    this.drawTo(target)
  }

  /**
   * Folds one component's coverage into prevCov via combineMode → target.
   * @param mask - The component mask.
   * @param prevCov - Coverage so far.
   * @param target - The destination.
   * @param combineMode - Shader code of the combine mode.
   */
  protected passCoverage(mask: Mask, prevCov: Target, target: Target, combineMode: number): void {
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
   * Applies a group's base adjustments through its prebaked coverage texture.
   * @param base - The group's base mask.
   * @param coverage - The group's coverage.
   * @param source - The input.
   * @param target - The destination, or null for the canvas.
   * @param overlayOnly - Draw only the red mask overlay.
   */
  protected passMaskApply(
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
  protected passCopy(source: Target, target: Target | null): void {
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
  protected passBlur(source: Target): Target {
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
  protected passFinish(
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
    setGlFinishUniforms(gl, u => this.loc(name, u), settings, this.detailScale, this.outputSharpen)
    gl.uniform1f(this.loc(name, "uGrainSeed"), grainSeed)
    const tu = this.tu
    gl.uniform1f(this.loc(name, "uAspect"), tu.outputWidth / Math.max(tu.outputHeight, 1))
    gl.uniform4f(this.loc(name, "uTile"), ...tu.tile)
    gl.uniform1i(this.loc(name, "uFlipY"), 0)
    this.drawTo(target)
  }
}
