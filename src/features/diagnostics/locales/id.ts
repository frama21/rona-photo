import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "diagnostics.dialog.building": "Menyiapkan…",
  "diagnostics.dialog.copied": "Tersalin",
  "diagnostics.dialog.copy": "Salin",
  "diagnostics.dialog.copy-failed": "Tidak bisa disalin. Pilih teksnya lalu salin secara manual.",
  "diagnostics.dialog.description": "Untuk laporan bug. Tidak ada yang dikirim — tinjau dulu, lalu salin sendiri.",
  "diagnostics.dialog.title": "Salin diagnostik"
}
