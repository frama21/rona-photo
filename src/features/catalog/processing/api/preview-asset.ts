import type { ImageRecord } from "@/shared/entities/image-record"

/** Marks previews rendered from a RAW demosaic (vs. the embedded JPEG). */
const DEMOSAIC_PREVIEW_SUFFIX = "-demosaic"

/**
 * The persisted preview asset an image renders from (RAW demosaic vs embedded). Its own module so the
 * thumbnail and preview services can name assets without importing the loader (which imports them back).
 * @param image - The photo.
 * @returns The preview's file name.
 */
export function previewAssetName(image: ImageRecord): string {
  return image.isRaw ? `${image.id}${DEMOSAIC_PREVIEW_SUFFIX}.jpg` : `${image.id}.jpg`
}
