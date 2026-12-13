import { PHONE_MAX_MEGAPIXELS, PHONE_MIN_DEVICE_MEMORY_GB } from "@/core/export/constants/zoom-tiles.constants"
import type { ZoomGateInput } from "@/core/export/types/zoom-tiles.types"

/**
 * Whether Develop may show a photo at full resolution when zoomed in (ADR-0051). A desktop always may, with a GPU
 * renderer; a phone or tablet only for a photo of at most 24 MP and with `deviceMemory` of at least 6 GB (a hidden
 * memory figure counts as not enough), because one full decode adds 385-447 MB to the renderer.
 * @param input - The device and the photo.
 * @returns True when full-resolution zoom tiles are allowed.
 */
export function canZoomFullRes(input: ZoomGateInput): boolean {
  if (!input.gpu) return false
  if (!input.touch) return true
  const megapixels = Math.round((input.width * input.height) / 1_000_000)
  return (
    megapixels <= PHONE_MAX_MEGAPIXELS &&
    input.deviceMemoryGB !== undefined &&
    input.deviceMemoryGB >= PHONE_MIN_DEVICE_MEMORY_GB
  )
}
