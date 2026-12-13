import { SCRATCH_UNIT } from "@/core/render/constants"
import type { GlTargetFormat, RenderSet, Target } from "@/core/render/types"
import { setLinearClamp } from "./gl-texture.helpers"
import { setTargets } from "./render-cache.helpers"

/**
 * Creates a render target (texture + framebuffer).
 * @param gl - The WebGL2 context.
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @param format - Storage format.
 * @returns The target.
 */
export function createGlTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  format: GlTargetFormat
): Target {
  const half = format.endsWith("16f")
  const single = format.startsWith("r") && !format.startsWith("rgba")
  const internal = { rgba16f: gl.RGBA16F, rgba8: gl.RGBA8, r16f: gl.R16F, r8: gl.R8 }[format]
  const texture = gl.createTexture()!
  gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    internal,
    width,
    height,
    0,
    single ? gl.RED : gl.RGBA,
    half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    null
  )
  setLinearClamp(gl)
  const fbo = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  return { texture, fbo, width, height }
}

/**
 * Deletes a render target's texture and framebuffer.
 * @param gl - The WebGL2 context.
 * @param target - The target.
 */
export function deleteGlTarget(gl: WebGL2RenderingContext, target: Target): void {
  gl.deleteTexture(target.texture)
  gl.deleteFramebuffer(target.fbo)
}

/**
 * The targets for one canvas size: 3 full-res ping-pong targets, 2 half-res blur targets (TDD §9.1) and 2
 * full-res float16 coverage targets (band-free gradient masks). Without float targets they fall back to RGBA8.
 * @param gl - The WebGL2 context.
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @param floatOk - Whether half-float render targets exist.
 * @returns The set, with an empty coverage cache.
 */
export function createGlRenderSet(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  floatOk: boolean
): RenderSet<Target> {
  const full = floatOk ? "rgba16f" : "rgba8"
  const bw = Math.max(1, Math.round(width / 2))
  const bh = Math.max(1, Math.round(height / 2))
  return {
    targets: [0, 1, 2].map(() => createGlTarget(gl, width, height, full)),
    blurTargets: [0, 1].map(() => createGlTarget(gl, bw, bh, "rgba8")),
    coverageTargets: [0, 1].map(() => createGlTarget(gl, width, height, full)),
    geometryKey: null,
    coverage: new Map()
  }
}

/**
 * Deletes every target of a set.
 * @param gl - The WebGL2 context.
 * @param set - The set.
 */
export function deleteGlRenderSet(gl: WebGL2RenderingContext, set: RenderSet<Target>): void {
  for (const t of setTargets(set)) deleteGlTarget(gl, t)
  set.coverage.clear()
}
