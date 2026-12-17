import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "shell.project-banners.changes-could-not-be": "Perubahan tidak bisa disimpan.",
  "shell.project-banners.read-only-project": "Proyek hanya-baca.",
  "shell.project-banners.reload": "Muat ulang",
  "shell.project-banners.retry-save": "Coba lagi",
  "shell.project-banners.this-project-was-saved":
    "Proyek ini disimpan oleh RONA versi yang lebih baru, jadi dibuka dalam mode hanya-baca dan perubahanmu tidak akan disimpan. Perbarui RONA untuk mengeditnya.",
  "shell.project-banners.photos-unreadable":
    "{count, plural, other {# foto di project ini tidak bisa dibaca}} dari penyimpanan browser, jadi project dibuka baca-saja untuk melindungi yang tersisa. File aslimu tidak diubah.",
  "shell.project-banners.update-note":
    "Pekerjaanmu tersimpan. Versi baru dipasang saat kamu menutup proyek ini, atau muat ulang sekarang.",
  "shell.project-banners.update-ready": "Versi baru sudah siap",
  "shell.project-banners.your-edits-are-still":
    "Editanmu masih ada di layar. Biarkan tab ini tetap terbuka dan pastikan folder proyek bisa diakses.",
  "project.changed-outside-title": "Project diubah di luar {app}",
  "project.changed-outside-note":
    "Ada perubahan di sini yang belum tersimpan. Muat ulang untuk memakai versi lain, atau pertahankan punyamu dan simpan di atasnya.",
  "project.reload": "Muat ulang",
  "project.keep-mine": "Pertahankan punyaku",
  "catalog.damaged-title": "Katalog bersama rusak",
  "catalog.damaged-note":
    "Tanda dan koleksi hanya dibaca sampai dipulihkan. File rusak disimpan sebagai salinan, tidak dihapus.",
  "catalog.restore-backup": "Pulihkan dari cadangan",
  "catalog.start-new": "Mulai katalog baru",
  "catalog.damaged-hide": "Sembunyikan untuk sesi ini"
}
