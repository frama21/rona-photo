import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "shortcuts.shortcuts-help-dialog.click-a-shortcut-to":
    "Klik sebuah pintasan untuk mengubahnya, lalu tekan tombol barunya. Pintasan khusus Edit hanya berlaku di tampilan Edit.",
  "shortcuts.shortcuts-help-dialog.keyboard-shortcuts": "Pintasan keyboard"
}
