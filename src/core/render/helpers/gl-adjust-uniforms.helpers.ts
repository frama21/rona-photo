import { whiteBalanceGains } from "@/core/color/helpers"
import type { RawColor } from "@/core/color/types"
import { COLOR_RANGES, type EditSettings } from "@/core/entities/edit-settings"
import { wheelTint } from "./gpu-codes.helpers"
import { setPv2AdjustUniforms } from "./gl-texture.helpers"
import { setToneCurveUniforms } from "./tone-curve-uniforms.helpers"

/**
 * Sets FRAG_ADJUST's uniforms on the bound program, except the LUT (its texture is the renderer's).
 * @param gl - The WebGL2 context.
 * @param loc - Uniform location lookup of the adjust program.
 * @param color - The linear source's camera colour, or null.
 * @param settings - The develop settings.
 */
export function setGlAdjustUniforms(
  gl: WebGL2RenderingContext,
  loc: (uniform: string) => WebGLUniformLocation | null,
  color: RawColor | null,
  settings: EditSettings
): void {
  const gains = whiteBalanceGains(settings.temp, settings.tint)
  gl.uniform3f(loc("uWBGains"), gains[0], gains[1], gains[2])
  const baseline = setPv2AdjustUniforms(gl, loc, color, settings)
  gl.uniform1f(loc("uExposure"), settings.exposure + baseline)
  gl.uniform1f(loc("uContrast"), color ? 0 : settings.contrast / 100)
  gl.uniform1f(loc("uHighlights"), color ? 0 : settings.highlights / 100)
  gl.uniform1f(loc("uShadows"), color ? 0 : settings.shadows / 100)
  gl.uniform1f(loc("uWhites"), color ? 0 : settings.whites / 100)
  gl.uniform1f(loc("uBlacks"), color ? 0 : settings.blacks / 100)
  gl.uniform1f(loc("uVibrance"), settings.vibrance / 100)
  gl.uniform1f(loc("uSaturation"), settings.saturation / 100)
  gl.uniform1f(loc("uDehaze"), settings.dehaze / 100)
  gl.uniform1i(loc("uMonochrome"), settings.monochrome ? 1 : 0)
  setToneCurveUniforms(gl, loc, settings)

  const hslFlat = new Float32Array(24)
  COLOR_RANGES.forEach((range, i) => {
    const a = settings.hsl[range]
    hslFlat[i * 3] = a.hue / 100
    hslFlat[i * 3 + 1] = a.sat / 100
    hslFlat[i * 3 + 2] = a.lum / 100
  })
  gl.uniform3fv(loc("uHSL"), hslFlat)

  const cg = settings.colorGrading
  gl.uniform3f(loc("uGradeShadows"), ...wheelTint(cg.shadows))
  gl.uniform3f(loc("uGradeMidtones"), ...wheelTint(cg.midtones))
  gl.uniform3f(loc("uGradeHighlights"), ...wheelTint(cg.highlights))
  gl.uniform3f(loc("uGradeLum"), cg.shadows.lum / 100, cg.midtones.lum / 100, cg.highlights.lum / 100)
  gl.uniform4f(loc("uGradeGlobal"), ...wheelTint(cg.global), cg.global.lum / 100)
  gl.uniform1f(loc("uGradeBlending"), cg.blending / 100)
  gl.uniform1f(loc("uGradeBalance"), cg.balance / 100)
}
