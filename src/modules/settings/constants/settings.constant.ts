import type { SettingsSection } from "@/app/stores"
import type { MessageKey } from "@/shared/i18n"

/** The Settings sections, in nav order (About first: it is the section Settings opens on). */
export const SECTIONS: Array<{ id: SettingsSection; labelKey: MessageKey }> = [
  { id: "about", labelKey: "settings.section.about" },
  { id: "appearance", labelKey: "settings.section.appearance" },
  { id: "shortcuts", labelKey: "settings.section.shortcuts" },
  { id: "performance", labelKey: "settings.section.performance" },
  { id: "storage", labelKey: "settings.section.storage" },
  { id: "claude-code", labelKey: "settings.section.claude-code" },
  { id: "changelog", labelKey: "settings.section.changelog" }
]
