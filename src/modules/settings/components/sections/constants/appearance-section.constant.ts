import type { AccentColor } from "@/app/stores/index"
import type { MessageKey } from "@/shared/i18n/index"

// Each swatch reads the single --accent-<id> token from tokens.css (no duplicated literals), so the picker can't
// drift from the live accent. Blue is the default (doc 03 §3.2).
export const ACCENTS: Array<{ id: AccentColor; labelKey: MessageKey }> = [
  { id: "blue", labelKey: "settings.accent.blue" },
  { id: "violet", labelKey: "settings.accent.violet" },
  { id: "emerald", labelKey: "settings.accent.emerald" },
  { id: "rose", labelKey: "settings.accent.rose" }
]
