import type { SettingsSection } from "@/app/stores"
import type { MessageKey } from "@/shared/i18n"

/** The Settings sections, in nav order. */
export const SECTIONS: Array<{ id: SettingsSection; labelKey: MessageKey }> = [
  { id: "general", labelKey: "settings.section.general" },
  { id: "appearance", labelKey: "settings.section.appearance" },
  { id: "performance", labelKey: "settings.section.performance" },
  { id: "shortcuts", labelKey: "settings.section.shortcuts" },
  { id: "storage", labelKey: "settings.section.storage" },
  { id: "about", labelKey: "settings.section.about" }
]
