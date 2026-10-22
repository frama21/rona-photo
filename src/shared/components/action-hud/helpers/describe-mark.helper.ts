import type { MessageKey } from "@/shared/i18n"
import type { AppEvents } from "@/shared/events/types/app-events.types"
import type { Translate } from "../types/action-hud.types"

/**
 * The words for a rating, flag or colour label that was just set.
 * @param mark - The `photo-marked` payload.
 * @param t - The translate function.
 * @returns The message, with the number of photos when more than one.
 */
export function describeMark(mark: AppEvents["photo-marked"], t: Translate): string {
  let text: string
  if (mark.kind === "rating") {
    text = mark.value === 0 ? t("ui.action-hud.rating-cleared") : t("ui.action-hud.rated", { count: mark.value })
  } else if (mark.kind === "flag") {
    text = t(`ui.action-hud.flag-${mark.value}` as MessageKey)
  } else {
    text =
      mark.value === "none"
        ? t("ui.action-hud.label-cleared")
        : t("ui.action-hud.label", { color: t(`metadata.color-label.${mark.value}` as MessageKey) })
  }
  return mark.ids.length > 1 ? `${text} · ${t("common.photo-count", { count: mark.ids.length })}` : text
}
