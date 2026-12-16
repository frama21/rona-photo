import { clamp } from "@/core/helpers"
import type { EditSettings } from "@/core/entities/edit-settings"
import { sharpenTerms } from "./detail-scale.helpers"

/**
 * Sets FRAG_FINISH's develop-slider uniforms (clarity, sharpening, noise reduction, vignette, grain) on the bound program.
 * @param gl - The WebGL2 context.
 * @param loc - Uniform location lookup of the finish program.
 * @param settings - The develop settings.
 * @param detailScale - Output pixels per preview pixel.
 * @param outputSharpen - Output sharpening (percent).
 */
export function setGlFinishUniforms(
  gl: WebGL2RenderingContext,
  loc: (uniform: string) => WebGLUniformLocation | null,
  settings: EditSettings,
  detailScale: number,
  outputSharpen: number
): void {
  gl.uniform1f(loc("uClarity"), settings.clarity / 100)
  const sharp = sharpenTerms(settings.sharpening, detailScale, outputSharpen)
  gl.uniform1f(loc("uSharpenAmount"), sharp.amount)
  gl.uniform1f(loc("uSharpenRadius"), sharp.radius)
  gl.uniform1f(loc("uOutSharpen"), sharp.outAmount)
  gl.uniform1f(loc("uOutRadius"), sharp.outRadius)
  gl.uniform1f(loc("uDetailScale"), detailScale)
  gl.uniform1f(loc("uSharpenDetail"), settings.sharpening.detail / 100)
  gl.uniform1f(loc("uSharpenMasking"), settings.sharpening.masking / 100)
  gl.uniform1f(loc("uNRLum"), settings.noiseReduction.luminance / 100)
  gl.uniform1f(loc("uNRLumDetail"), settings.noiseReduction.luminanceDetail / 100)
  gl.uniform1f(loc("uNRLumContrast"), settings.noiseReduction.luminanceContrast / 100)
  gl.uniform1f(loc("uNRColor"), settings.noiseReduction.color / 100)
  gl.uniform1f(loc("uNRColorDetail"), settings.noiseReduction.colorDetail / 100)
  gl.uniform4f(
    loc("uVignette"),
    settings.vignette.amount / 100,
    settings.vignette.midpoint / 100,
    settings.vignette.feather / 100,
    clamp(settings.vignette.roundness / 100, -1, 1)
  )
  gl.uniform3f(
    loc("uGrain"),
    settings.grain.amount / 100,
    settings.grain.size / 100,
    settings.grain.roughness / 100
  )
}
