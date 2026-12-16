import type { EditSettings } from "@/core/entities/edit-settings"
import { withCoverScale } from "@/core/render/helpers"
import type { TileSpec } from "@/core/render/types"
import { outputToSourceUV } from "./tile-geometry.helpers"

/**
 * The geometry pass on the CPU: each pixel of a padded tile is read where the GPU would read it (the WebGL2
 * convention, which the golden renders use), bilinear, and left transparent outside the photo.
 * @param source - RGBA of `spec.sourceRegion`, top-down.
 * @param settings - The develop settings.
 * @param spec - The tile and its source region.
 * @returns The tile's pixels, before any colour adjustment.
 */
export function warpTile(source: Uint8ClampedArray, settings: EditSettings, spec: TileSpec): ImageData {
  const { rect, sourceRegion: region, sourceWidth: sw, sourceHeight: sh } = spec
  const aspect = sw / Math.max(sh, 1)
  const effective = withCoverScale(settings, aspect, true)
  const out = new ImageData(rect.width, rect.height)
  const lastX = region.width - 1
  const lastY = region.height - 1
  for (let y = 0; y < rect.height; y++) {
    const v = (rect.y + y + 0.5) / spec.outputHeight
    for (let x = 0; x < rect.width; x++) {
      const uv = outputToSourceUV((rect.x + x + 0.5) / spec.outputWidth, v, effective, aspect, true)
      const [gu, gv] = uv[0]
      if (gu < 0 || gu > 1 || gv < 0 || gv > 1) continue
      const i = (y * rect.width + x) * 4
      // Green, red and blue are sampled apart: lens chromatic aberration scales them differently.
      for (const [channel, [su, sv]] of [uv[1], uv[0], uv[2]].entries()) {
        const fx = Math.min(lastX, Math.max(0, su * sw - 0.5 - region.x))
        const fy = Math.min(lastY, Math.max(0, sv * sh - 0.5 - region.y))
        const x0 = Math.floor(fx)
        const y0 = Math.floor(fy)
        const x1 = Math.min(lastX, x0 + 1)
        const y1 = Math.min(lastY, y0 + 1)
        const tx = fx - x0
        const ty = fy - y0
        const top =
          source[(y0 * region.width + x0) * 4 + channel] * (1 - tx) +
          source[(y0 * region.width + x1) * 4 + channel] * tx
        const bottom =
          source[(y1 * region.width + x0) * 4 + channel] * (1 - tx) +
          source[(y1 * region.width + x1) * 4 + channel] * tx
        out.data[i + channel] = top * (1 - ty) + bottom * ty
      }
      out.data[i + 3] = 255
    }
  }
  return out
}
