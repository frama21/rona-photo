import type { RetouchSpot } from "@/core/entities/edit-settings"
import type { HalfImage, RawColor } from "@/core/color/types"
import { applyRetouch, applyRetouchLinear } from "@/core/render/helpers"
import { spotRegion } from "@/core/export/helpers"
import type { SourceTileCache } from "./source-tile-cache.service"

/**
 * Bakes retouch spots into the source tile cache, one spot at a time and in order (a later spot sees earlier ones,
 * exactly as the full-image bake does). Each spot only loads the region it touches, so memory is bounded by the spot
 * size, not the photo.
 * @param cache - The photo's source cache (8-bit RGBA or half-float RGBA).
 * @param spots - The spots, in edit order.
 * @param color - The RAW colour data for half-float sources; omit for 8-bit and display sources.
 */
export async function bakeRetouchIntoCache(
  cache: SourceTileCache,
  spots: RetouchSpot[],
  color?: RawColor
): Promise<void> {
  const { width, height } = cache
  for (const spot of spots) {
    const rect = spotRegion(spot, width, height)
    if (!rect) continue
    const frame = { x: rect.x, y: rect.y, width, height }
    const bytes = (await cache.readRegion(rect)).slice()
    if (cache.bytesPerPixel === 8) {
      const data = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2)
      const size = { width: rect.width, height: rect.height, data }
      const out = applyRetouchLinear<HalfImage>(
        color ? { kind: "linear", ...size, color } : { kind: "display", ...size },
        [spot],
        frame
      )
      await cache.writeRegion(rect, new Uint8Array(out.data.buffer, out.data.byteOffset, out.data.byteLength))
    } else {
      const canvas = new OffscreenCanvas(rect.width, rect.height)
      canvas
        .getContext("2d")!
        .putImageData(new ImageData(new Uint8ClampedArray(bytes.buffer), rect.width, rect.height), 0, 0)
      const out = applyRetouch(canvas, [spot], frame) as OffscreenCanvas
      const img = out.getContext("2d")!.getImageData(0, 0, rect.width, rect.height)
      await cache.writeRegion(rect, new Uint8Array(img.data.buffer))
    }
  }
}
