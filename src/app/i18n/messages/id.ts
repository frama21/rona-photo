import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "app.app.lights-out-press-l": "Lampu mati — tekan L untuk keluar",
  "app.app.opening-workspace": "Membuka ruang kerja",
  "app.app.turn-the-lights-back": "Nyalakan lampu kembali",
  "app.router.back-to-projects": "Kembali ke daftar proyek",
  "app.router.resume-body":
    "Proyek ini ada di folder di komputermu. Browser perlu izinmu lagi sebelum LUMEN bisa membukanya kembali.",
  "app.router.resume-button": "Izinkan akses dan lanjutkan",
  "app.router.resume-title": "Lanjutkan proyek",
  "app.export-crash.title": "Ekspor terakhir tidak selesai",
  "app.export-crash.note":
    "LUMEN dimuat ulang saat ekspor berjalan (langkah terakhir: {phase}). Pengaturan → Salin diagnostik memuat detailnya jika kamu ingin melaporkannya.",
  "app.pwa.offline": "Kamu sedang offline",
  "app.pwa.offline-note": "Pengeditan tetap berjalan; fotomu memang tidak butuh jaringan.",
  "app.pwa.offline-ready": "Siap dipakai offline",
  "app.pwa.offline-ready-note": "LUMEN sudah terpasang di perangkat ini dan bisa dibuka tanpa koneksi.",
  "app.pwa.online": "Kembali online",
  "app.pwa.update-available": "Versi baru LUMEN tersedia",
  "app.pwa.update-note":
    "Pekerjaanmu tersimpan. Perbarui sekarang, atau pembaruan terpasang saat proyek ini ditutup.",
  "app.pwa.update-now": "Perbarui sekarang",
  "app.pwa.updated": "LUMEN diperbarui ke v{version}",
  "app.error-boundary.edits-saved": "Suntinganmu tersimpan di perangkat dan akan dipulihkan.",
  "app.error-boundary.reload-app": "Muat ulang aplikasi",
  "app.error-boundary.something-went-wrong": "Ada yang tidak beres",
  "app.error-boundary.try-again": "Coba lagi",
  "app.error-boundary.unexpected": "Terjadi kesalahan tak terduga.",
  "catalog.confirm-delete.confirm":
    "Hapus permanen {subject} dari disk?\n\nFile asli dihapus dari drive-mu beserta sidecar LUMEN-nya. Ini tidak bisa dibatalkan.",
  "catalog.batch-undo.synced": "{count} foto disamakan dari {name}",
  "catalog.batch-undo.undone": "Dibatalkan · {count} foto dikembalikan",
  "catalog.confirm-delete.delete-failed": "Gagal menghapus",
  "catalog.confirm-delete.deleted-from-disk": "{count, plural, other {# foto}} dihapus dari disk",
  "catalog.confirm-delete.nothing-was-deleted": "Tidak ada yang dihapus",
  "catalog.confirm-delete.some-failed": "{count, plural, other {# foto gagal dihapus dan tetap ada di katalog.}}",
  "shell.activity.title": "Aktivitas",
  "shell.activity.hide-details": "Sembunyikan detail",
  "shell.activity.show-details": "Tampilkan detail",
  "shell.project-banners.changes-could-not-be": "Perubahan tidak bisa disimpan.",
  "shell.project-banners.read-only-project": "Proyek hanya-baca.",
  "shell.project-banners.reload": "Muat ulang",
  "shell.project-banners.this-project-was-saved":
    "Proyek ini disimpan oleh LUMEN versi yang lebih baru, jadi dibuka dalam mode hanya-baca dan perubahanmu tidak akan disimpan. Perbarui LUMEN untuk mengeditnya.",
  "shell.project-banners.update-note":
    "Pekerjaanmu tersimpan. Versi baru dipasang saat kamu menutup proyek ini, atau muat ulang sekarang.",
  "shell.project-banners.update-ready": "Versi baru sudah siap",
  "shell.project-banners.your-edits-are-still":
    "Editanmu masih ada di layar. Biarkan tab ini tetap terbuka dan pastikan folder proyek bisa diakses.",
  "shell.save-status.failed": "Gagal menyimpan",
  "shell.save-status.ready": "Siap",
  "shell.save-status.saved": "Tersimpan",
  "shell.save-status.saving": "Menyimpan…",
  "shell.status-bar.cancel-operation": "Batalkan {operation}",
  "shell.status-bar.selected-count": "{count} dipilih",
  "shell.status-bar.status-bar": "Bilah status",
  "shell.top-navbar.application-mode": "Mode aplikasi",
  "shell.top-navbar.available-for-folder-bound": "Hanya untuk proyek terikat folder",
  "shell.top-navbar.before-after": "Sebelum / Sesudah",
  "shell.top-navbar.before-after-2": "Sebelum / Sesudah (\\)", // NOSONAR: catalogue guards read quoted strings only
  "shell.top-navbar.close-project": "Tutup proyek",
  "shell.top-navbar.collapse-sidebar": "Ciutkan bilah samping",
  "shell.top-navbar.expand-sidebar": "Bentangkan bilah samping",
  "shell.top-navbar.import-photos": "Impor foto…",
  "shell.top-navbar.library": "Pustaka",
  "shell.top-navbar.no-photos-selected": "Belum ada foto yang dipilih",
  "shell.top-navbar.no-sidecars-written": "Tidak ada sidecar yang ditulis",
  "shell.top-navbar.project-menu": "Menu proyek",
  "shell.top-navbar.sidecars-unavailable": "Sidecar tidak tersedia",
  "shell.top-navbar.sidecars-written": "Sidecar ditulis untuk {count, plural, other {# foto}}",
  "shell.top-navbar.write-sidecars-json-xmp": "Tulis sidecar (JSON + XMP)"
}
