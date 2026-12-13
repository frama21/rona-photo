import type { LinearImage, RawColor } from "@/core/color/types/raw-color.types"
import type { PhotoMatch } from "@/shared/entities/edit-settings"
import { linearToDisplayRgba } from "@/core/color/helpers/linear-image.helpers"
import { SCRATCH_UNIT } from "@/core/render/constants/webgl-renderer.constants"
import { isLinearImage, packProfile, pv2AdjustInputs, pv2Tone } from "./pv2-input.helpers"
import type { EditSettings } from "@/shared/entities/edit-settings"

/**
 * Sets the bound 2D texture to bilinear filtering with edge clamping (every WebGL2 texture RONA samples).
 * @param gl - The WebGL2 context, with the texture bound to TEXTURE_2D.
 */
export function setLinearClamp(gl: WebGL2RenderingContext): void {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

/**
 * Uploads a renderer source into the bound 2D texture: a bitmap/canvas as RGBA8 sRGB; a PV2 linear RAW as RGBA16F
 * when half-float targets exist, else as its as-shot display rendering (RGBA8).
 * @param gl - The WebGL2 context, with the texture bound to TEXTURE_2D.
 * @param source - The photo.
 * @param floatOk - Whether half-float render targets are available.
 * @param match - Without float targets, the photo's camera look (ADR-0032) for its 8-bit rendering.
 * @returns The linear source's camera colour, or null when the texture holds display-referred sRGB.
 */
export function uploadSourceTexture(
  gl: WebGL2RenderingContext,
  source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage,
  floatOk: boolean,
  match?: PhotoMatch
): RawColor | null {
  const { RGBA, RGBA8, UNSIGNED_BYTE, TEXTURE_2D } = gl
  if (!isLinearImage(source)) gl.texImage2D(TEXTURE_2D, 0, RGBA8, RGBA, UNSIGNED_BYTE, source)
  else if (floatOk)
    gl.texImage2D(TEXTURE_2D, 0, gl.RGBA16F, source.width, source.height, 0, RGBA, gl.HALF_FLOAT, source.data)
  else {
    const display = new ImageData(linearToDisplayRgba(source, match), source.width, source.height)
    gl.texImage2D(TEXTURE_2D, 0, RGBA8, RGBA, UNSIGNED_BYTE, display)
  }
  setLinearClamp(gl)
  return isLinearImage(source) && floatOk ? source.color : null
}

/**
 * Sets FRAG_ADJUST's PV2 uniforms (input mode and the two matrices) on the bound program.
 * @param gl - The WebGL2 context.
 * @param loc - Uniform location lookup for the adjust program.
 * @param color - The linear source's camera colour, or null.
 * @param settings - The develop settings (camera profile and, for PV2, the tone sliders).
 * @returns The EV to add to the user's Exposure (the baseline exposure).
 */
export function setPv2AdjustUniforms(
  gl: WebGL2RenderingContext,
  loc: (uniform: string) => WebGLUniformLocation | null,
  color: RawColor | null,
  settings: EditSettings
): number {
  const pv2 = pv2AdjustInputs(color)
  gl.uniform1i(loc("uInputLinear"), pv2.linear)
  gl.uniformMatrix3fv(loc("uCamToWork"), true, [...pv2.camToWork])
  gl.uniformMatrix3fv(loc("uWorkToOut"), true, [...pv2.workToOut])
  const p = packProfile(settings.cameraProfile)
  const t = pv2Tone(settings)
  gl.uniform4f(loc("uPv2Tone"), t.highlights, t.shadows, t.whites, t.blacks)
  gl.uniform1f(loc("uPv2Contrast"), t.contrast)
  gl.uniform4fv(loc("uProfCurve"), p.subarray(0, 4))
  gl.uniform4fv(loc("uProfLook"), p.subarray(4, 8))
  gl.uniform4fv(loc("uProfSector"), p.subarray(8, 16))
  gl.uniform4fv(loc("uProfGate"), p.subarray(16, 20))
  return pv2.exposureOffset
}

/**
 * Uploads a linear source again as its 8-bit display rendering in another camera look (no half-float targets).
 * @param gl - The WebGL2 context.
 * @param tex - The source texture.
 * @param source - The linear photo.
 * @param match - The photo's camera look (ADR-0032).
 */
export function reupload(
  gl: WebGL2RenderingContext,
  tex: WebGLTexture | null,
  source: LinearImage,
  match?: PhotoMatch
): void {
  gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  uploadSourceTexture(gl, source, false, match)
}
