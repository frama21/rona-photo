import type { ImageRecord } from "@/core/entities/image-record"
import { DEMOSAIC_PREVIEW_SUFFIX, LINEAR_PREVIEW_SUFFIX } from "@/core/render/constants"

/**
 * The persisted preview asset an image renders from (RAW demosaic vs embedded).
 * @param image - The photo.
 * @returns The preview's file name.
 */
export function previewAssetName(image: ImageRecord): string {
  return image.isRaw ? `${image.id}${DEMOSAIC_PREVIEW_SUFFIX}.jpg` : `${image.id}.jpg`
}

/**
 * The cached PV2 linear preview of a RAW (Develop's GPU source).
 * @param image - The photo.
 * @returns The asset's file name.
 */
export function linearPreviewAssetName(image: ImageRecord): string {
  return `${image.id}${LINEAR_PREVIEW_SUFFIX}`
}

/**
 * Whether a photo has a PV2 linear source (a RAW RONA decodes itself), which Develop can start from on the GPU.
 * @param image - The photo.
 * @returns True for a decodable, non-enhanced RAW.
 */
export function hasLinearSource(image: ImageRecord): boolean {
  return image.isRaw && !image.enhanced && !image.unsupported
}
