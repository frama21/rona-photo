import type { MessageKey } from "@/shared/i18n/index"

/** Quality presets for the export dialog's starting value (UID §14.4). */
export const EXPORT_QUALITY_CHOICES: Array<{ value: number; labelKey: MessageKey }> = [
  { value: 100, labelKey: "settings.quality.maximum" },
  { value: 92, labelKey: "settings.quality.high" },
  { value: 85, labelKey: "settings.quality.recommended" },
  { value: 75, labelKey: "settings.quality.smaller" },
  { value: 60, labelKey: "settings.quality.web" }
]
