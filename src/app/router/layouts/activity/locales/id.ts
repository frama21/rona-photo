import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "shell.activity.title": "Aktivitas",
  "shell.activity.hide-details": "Sembunyikan detail",
  "shell.activity.show-details": "Tampilkan detail",
  "shell.activity.failed": "{operation} gagal",
  "shell.activity.dismiss": "Tutup"
}
