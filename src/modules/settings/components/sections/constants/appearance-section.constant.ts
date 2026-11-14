import type { AccentColor } from "@/app/stores/index"
import type { MessageKey } from "@/shared/i18n/index"

// Each swatch reads the single --accent-<id> token from tokens.css (no duplicated literals), so the picker can't
// drift from the live accent. The three suite logo colours; Ember, the RONA logo colour, is the default (ADR-0039).
export const ACCENTS: Array<{ id: AccentColor; labelKey: MessageKey }> = [
  { id: "ember", labelKey: "settings.accent.ember" },
  { id: "teal", labelKey: "settings.accent.teal" },
  { id: "blue", labelKey: "settings.accent.blue" }
]
