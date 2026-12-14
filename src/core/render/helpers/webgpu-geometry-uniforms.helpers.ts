import { degToRad, clamp } from "@/core/helpers"
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { TileUniforms } from "@/core/render/types"

/**
 * Uniforms for the WebGPU geometry pass.
 * @param settings - The develop settings.
 * @param applyCrop - Whether to apply the crop.
 * @param tu - The tile uniforms.
 * @param cover - The covering zoom (`coverScale`).
 * @returns The uniform block.
 */
export function geometryUniforms(
  settings: EditSettings,
  applyCrop: boolean,
  tu: TileUniforms,
  cover: number
): Float32Array {
  const g = settings.geometry
  const c = settings.crop
  const useCrop = applyCrop && c.enabled
  const rect = useCrop ? c.rect : { x: 0, y: 0, width: 1, height: 1 }
  const totalAngle = g.rotate + (useCrop ? c.angle : 0)
  const lens = settings.lensProfile
  const defr = settings.defringe
  const d = new Float32Array(8 * 4)
  d.set(tu.tile, 24)
  d.set(tu.srcRegion, 28)
  d.set([rect.x, rect.y, rect.width, rect.height], 0)
  d.set(
    [degToRad(totalAngle), (g.scale / 100) * cover, g.aspect / 100, lens.enabled ? lens.distortion / 100 : 0],
    4
  )
  d.set([g.flipH ? -1 : 1, g.flipV ? -1 : 1, g.vertical / 100, g.horizontal / 100], 8)
  d.set(
    [g.xOffset / 100, -g.yOffset / 100, lens.enabled ? lens.caRed / 100 : 0, lens.enabled ? lens.caBlue / 100 : 0],
    12
  )
  d.set(
    [
      defr.enabled ? clamp(defr.amount / 100, 0, 1) : 0,
      lens.enabled ? lens.vignetteAmount / 100 : 0,
      clamp(lens.vignetteMidpoint / 100, 0, 1),
      tu.srcSize[0] / Math.max(tu.srcSize[1], 1)
    ],
    16
  )
  d.set([g.rotate90 / 90, ...tu.srcSize, 0], 20)
  return d
}
