import type { ImageRecord } from "@engine/domain/image-record"

/**
 * The accessible name of a photo: file name plus everything the thumbnail shows only visually — rating, colour label,
 * flag, AI-enhanced (doc 03 §4.1: "Rating, LabelDot, FlagIcon — announce as text"). An aria-label replaces a
 * button's content, so without this the stars and dots are invisible to assistive tech.
 */
export function describePhoto(
  image: Pick<ImageRecord, "fileName" | "rating" | "colorLabel" | "flag" | "enhanced">
): string {
  const parts: string[] = [image.fileName]
  if (image.rating > 0) parts.push(`${image.rating} ${image.rating === 1 ? "star" : "stars"}`)
  if (image.colorLabel && image.colorLabel !== "none") parts.push(`${image.colorLabel} label`)
  if (image.flag === "pick") parts.push("picked")
  else if (image.flag === "reject") parts.push("rejected")
  if (image.enhanced) parts.push("AI enhanced")
  return parts.join(", ")
}
