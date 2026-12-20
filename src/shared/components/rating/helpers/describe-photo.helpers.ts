import type { ImageRecord } from "@/core/entities/image-record"
import type { t as Translate } from "@/shared/i18n"
import { labelName } from "./label-color.helpers"

/**
 * The accessible name of a photo: file name plus everything the thumbnail shows only visually — rating, colour label,
 * flag, AI-enhanced (doc 03 §4.1: "Rating, LabelDot, FlagIcon — announce as text"). An aria-label replaces a
 * button's content, so without this the stars and dots are invisible to assistive tech. `t` is passed in (not
 * imported) so callers re-run it when the language changes.
 * @param image - The photo.
 * @param t - The translate function.
 * @returns The accessible name.
 */
export function describePhoto(
  image: Pick<ImageRecord, "fileName" | "rating" | "colorLabel" | "flag" | "enhanced"> & { missing?: boolean },
  t: typeof Translate
): string {
  const parts: string[] = [image.fileName]
  if (image.rating > 0) parts.push(t("metadata.describe-photo.stars", { count: image.rating }))
  if (image.colorLabel && image.colorLabel !== "none")
    parts.push(t("metadata.describe-photo.label", { color: labelName(image.colorLabel, t) }))
  if (image.flag === "pick") parts.push(t("metadata.describe-photo.picked"))
  else if (image.flag === "reject") parts.push(t("metadata.describe-photo.rejected"))
  if (image.enhanced) parts.push(t("metadata.describe-photo.ai-enhanced"))
  if (image.missing) parts.push(t("metadata.describe-photo.missing"))
  return parts.join(", ")
}
