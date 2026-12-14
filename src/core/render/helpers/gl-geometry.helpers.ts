import { degToRad, clamp } from "@/core/helpers"
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { TileUniforms } from "@/core/render/types"

/**
 * Sets the geometry pass's uniforms: crop, rotation, keystone, distortion, chromatic aberration, defringe, tile.
 * Optics switches gate their corrections: when a switch is off the identity value (0) is fed rather than skipping
 * the pass, so the geometry work (crop/rotate/perspective) still runs.
 * @param gl - The WebGL2 context, with the geometry program in use.
 * @param loc - Uniform location lookup of that program.
 * @param settings - The develop settings.
 * @param applyCrop - Whether to apply the crop.
 * @param tu - The tile uniforms.
 * @param cover - The covering zoom (`coverScale`).
 */
export function setGeometryUniforms(
  gl: WebGL2RenderingContext,
  loc: (name: string) => WebGLUniformLocation | null,
  settings: EditSettings,
  applyCrop: boolean,
  tu: TileUniforms,
  cover: number
): void {
  const g = settings.geometry
  const c = settings.crop
  const useCrop = applyCrop && c.enabled
  const rect = useCrop ? c.rect : { x: 0, y: 0, width: 1, height: 1 }
  gl.uniform4f(loc("uCropRect"), rect.x, rect.y, rect.width, rect.height)
  gl.uniform1f(loc("uAngle"), degToRad(g.rotate + (useCrop ? c.angle : 0)))
  gl.uniform2f(loc("uFlip"), g.flipH ? -1 : 1, g.flipV ? -1 : 1)
  gl.uniform1i(loc("uRotate90"), g.rotate90 / 90)
  gl.uniform2f(loc("uPerspective"), g.vertical / 100, g.horizontal / 100)
  gl.uniform2f(loc("uOffset"), g.xOffset / 100, -g.yOffset / 100)
  gl.uniform1f(loc("uScale"), (g.scale / 100) * cover)
  gl.uniform1f(loc("uAspectSqueeze"), g.aspect / 100)
  const lens = settings.lensProfile
  gl.uniform1f(loc("uDistortion"), lens.enabled ? lens.distortion / 100 : 0)
  gl.uniform2f(loc("uCA"), lens.enabled ? lens.caRed / 100 : 0, lens.enabled ? lens.caBlue / 100 : 0)
  gl.uniform2f(
    loc("uLensVignette"),
    lens.enabled ? lens.vignetteAmount / 100 : 0,
    clamp(lens.vignetteMidpoint / 100, 0, 1)
  )
  const defringe = settings.defringe
  gl.uniform1f(loc("uDefringeAmount"), defringe.enabled ? clamp(defringe.amount / 100, 0, 1) : 0)
  gl.uniform1f(loc("uSrcAspect"), tu.srcSize[0] / Math.max(tu.srcSize[1], 1))
  gl.uniform4f(loc("uTile"), ...tu.tile)
  gl.uniform4f(loc("uSrcRegion"), ...tu.srcRegion)
  gl.uniform2f(loc("uSrcSize"), ...tu.srcSize)
}
