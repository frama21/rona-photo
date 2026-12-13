import type { ImageRecord } from "@/shared/entities/image-record"
import {
  DEMOSAIC_PREVIEW_SUFFIX,
  LINEAR_PREVIEW_SUFFIX
} from "@/shared/services/processing/constants/preview-asset.constants"

/**
 * The persisted preview asset an image renders from (RAW demosaic vs embedded). Its own module so the
 * thumbnail and preview services can name assets without importing the loader (which imports them back).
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
