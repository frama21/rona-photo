import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "app.route-error.body": "Terjadi masalah saat menampilkannya. Bagian lain aplikasi tetap berfungsi.",
  "app.route-error.chunk-body": "Kode layar ini gagal diunduh. Periksa koneksimu, lalu muat ulang.",
  "app.route-error.title": "Layar ini tidak bisa ditampilkan",
  "app.error-boundary.edits-saved": "Suntinganmu tersimpan di perangkat dan akan dipulihkan.",
  "app.error-boundary.edits-unsaved": "Suntingan terakhirmu mungkin belum tersimpan.",
  "app.error-boundary.reload-app": "Muat ulang aplikasi",
  "app.error-boundary.try-again": "Coba lagi",
  "app.error-boundary.unexpected": "Terjadi kesalahan tak terduga."
}
