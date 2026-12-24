import type { DisplayImage, LinearImage, RawColor } from "@/core/color/types"
import type { EditSettings, PhotoMatch } from "@/core/entities/edit-settings"
import { isDisplayImage, linearToDisplayRgba } from "@/core/color/helpers"
import { SCRATCH_UNIT } from "@/core/render/constants"
import { isLinearImage, packProfile, pv2AdjustInputs, pv2Tone } from "./pv2-input.helpers"
import type { Mask } from "@/core/entities/masks"
import { degToRad } from "@/core/helpers"
import type { TileUniforms } from "../types"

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
 * when half-float targets exist, else as its as-shot display rendering (RGBA8); a display image as RGBA16F (sampling
 * half floats needs no extension).
 * @param gl - The WebGL2 context, with the texture bound to TEXTURE_2D.
 * @param source - The photo.
 * @param floatOk - Whether half-float render targets are available.
 * @param match - Without float targets, the photo's camera look (ADR-0032) for its 8-bit rendering.
 * @returns The linear source's camera colour, or null when the texture holds display-referred sRGB.
 */
export function uploadSourceTexture(
  gl: WebGL2RenderingContext,
  source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage | DisplayImage,
  floatOk: boolean,
  match?: PhotoMatch
): RawColor | null {
  const { RGBA, RGBA8, UNSIGNED_BYTE, TEXTURE_2D } = gl
  if (isDisplayImage(source) || (isLinearImage(source) && floatOk))
    gl.texImage2D(TEXTURE_2D, 0, gl.RGBA16F, source.width, source.height, 0, RGBA, gl.HALF_FLOAT, source.data)
  else if (!isLinearImage(source)) gl.texImage2D(TEXTURE_2D, 0, RGBA8, RGBA, UNSIGNED_BYTE, source)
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

/**
 * Sets the WebGL2 shape and refine uniforms shared by the coverage and mask programs. Shapes, refine radius and aspect
 * are in full-frame units, even when the target is one tile.
 * @param gl - The context, with the program in use.
 * @param loc - Looks a uniform location up by name.
 * @param mask - The mask.
 * @param tu - The current tile's uniforms.
 * @param detailScale - Output pixels per preview pixel.
 */
export function setMaskShapeUniforms(
  gl: WebGL2RenderingContext,
  loc: (name: string) => WebGLUniformLocation | null,
  mask: Mask,
  tu: TileUniforms,
  detailScale: number
): void {
  let kind = 0 // texture-driven (brush + AI masks)
  if (mask.kind === "linear") kind = 1
  else if (mask.kind === "radial") kind = 2
  gl.uniform1i(loc("uMaskKind"), kind)
  gl.uniform1i(loc("uInvert"), mask.invert ? 1 : 0)
  gl.uniform1f(loc("uDensity"), mask.density / 100)
  gl.uniform1f(loc("uRefineExpand"), (mask.refineExpand ?? 0) / 100)
  gl.uniform1f(loc("uRefineSmooth"), (mask.refineSmooth ?? 0) / 100)
  gl.uniform2f(loc("uMaskTexel"), detailScale / tu.outputWidth, detailScale / tu.outputHeight)
  gl.uniform4f(loc("uTile"), ...tu.tile)
  if (mask.kind === "linear") gl.uniform4f(loc("uLinear"), mask.x0, 1 - mask.y0, mask.x1, 1 - mask.y1)
  else gl.uniform4f(loc("uLinear"), 0, 0, 0, 1)
  if (mask.kind === "radial") {
    gl.uniform4f(loc("uRadial"), mask.cx, 1 - mask.cy, mask.rx, mask.ry)
    // 1 - cy mirrors Y (WebGL's fragment v-space is bottom-up); negate the angle to match, so a positive angle spins
    // the same way here as in WebGPU and the SVG gizmo, which work in un-flipped mask space.
    gl.uniform2f(loc("uRadialParams"), degToRad(-mask.angle), mask.feather / 100)
  } else {
    gl.uniform4f(loc("uRadial"), 0.5, 0.5, 0.3, 0.3)
    gl.uniform2f(loc("uRadialParams"), 0, 0.5)
  }
}
