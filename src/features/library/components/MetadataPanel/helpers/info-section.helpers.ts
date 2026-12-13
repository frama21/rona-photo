import type { ImageRecord } from "@/shared/entities/image-record/index"

/**
 * The location shown for a photo: the user's override, else the camera's GPS.
 * @param image - The photo.
 * @returns The coordinates, or undefined.
 */
export function effectiveLocation(image: ImageRecord): { lat: number; lng: number } | undefined {
  return image.metadata.location ?? image.exif.gps
}
