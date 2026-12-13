import type { ColorLabel } from "@/shared/entities/image-record/index"
import type { MessageKey } from "@/shared/i18n/index"

export const LABEL_MENU: { value: ColorLabel; labelKey: MessageKey }[] = [
  { value: "none", labelKey: "metadata.color-label.none" },
  { value: "red", labelKey: "metadata.color-label.red" },
  { value: "yellow", labelKey: "metadata.color-label.yellow" },
  { value: "green", labelKey: "metadata.color-label.green" },
  { value: "blue", labelKey: "metadata.color-label.blue" },
  { value: "purple", labelKey: "metadata.color-label.purple" }
]
