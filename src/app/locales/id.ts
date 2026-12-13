import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "app.app.lights-out-press-l": "Lampu mati — tekan L untuk keluar",
  "app.app.opening-workspace": "Membuka ruang kerja",
  "app.app.turn-the-lights-back": "Nyalakan lampu kembali",
  "app.export-crash.title": "Ekspor terakhir tidak selesai",
  "app.pwa.offline": "Kamu sedang offline",
  "app.pwa.offline-note": "Pengeditan tetap berjalan; fotomu memang tidak butuh jaringan.",
  "app.pwa.offline-ready": "Siap dipakai offline",
  "app.pwa.offline-ready-note": "RONA sudah terpasang di perangkat ini dan bisa dibuka tanpa koneksi.",
  "app.pwa.online": "Kembali online",
  "app.pwa.update-available": "Versi baru RONA tersedia",
  "app.pwa.update-note":
    "Pekerjaanmu tersimpan. Perbarui sekarang, atau pembaruan terpasang saat proyek ini ditutup.",
  "app.pwa.update-now": "Perbarui sekarang",
  "app.pwa.updated": "RONA diperbarui ke v{version}",
  "app.error-boundary.something-went-wrong": "Ada yang tidak beres",
  "operation.cancelling": "Membatalkan…",
  "settings.resolution.1280": "1280 px — tercepat",
  "settings.resolution.1920": "1920 px — seimbang",
  "settings.resolution.2560": "2560 px — lebih tajam",
  "settings.resolution.3840": "3840 px — layar 4K",
  "catalog.read-only-toast":
    "Katalog bersama hanya baca: ditulis versi yang lebih baru atau tidak terbaca. Rating dan label tidak akan disimpan ke sana.",
  "catalog.updated-by-toast": "Katalog diperbarui oleh {app}",
  "mcp.connected-toast": "AI agent tersambung",
  "mcp.disconnected-toast": "AI agent terputus"
}
