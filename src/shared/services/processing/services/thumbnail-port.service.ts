/**
 * The seam between the preview loader and the thumbnail service. The thumbnail service imports the loader (it asks it
 * to warm a photo's source), and the loader needs to invalidate or render thumbnails in turn; the thumbnail service
 * registers itself here when it loads, so neither file imports the other's reverse direction.
 */
import type { ThumbnailPort } from "@/core/render/types"

let port: ThumbnailPort | null = null

/**
 * Registers the thumbnail service.
 * @param next - The thumbnail functions the loader calls.
 */
export function setThumbnailPort(next: ThumbnailPort): void {
  port = next
}

/**
 * The registered thumbnail service.
 * @returns The port, or null while the thumbnail service has not loaded.
 */
export function thumbnailPort(): ThumbnailPort | null {
  return port
}
