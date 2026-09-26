import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "welcome.welcome-page.about": "Tentang",
  "welcome.welcome-page.confirm-delete": 'Hapus proyek "{name}"? Ini tidak bisa dibatalkan.',
  "welcome.welcome-page.could-not-open-project": "Folder proyek tidak bisa dibuka",
  "welcome.welcome-page.delete-project": "Hapus proyek",
  "welcome.welcome-page.deleted-project": '"{name}" dihapus',
  "welcome.welcome-page.failed-to-delete-project": "Gagal menghapus proyek",
  "welcome.welcome-page.failed-to-open-project": "Gagal membuka proyek",
  "welcome.welcome-page.files-failed": "{count, plural, other {# file gagal diimpor}}",
  "welcome.welcome-page.folder-bound-projects-need":
    "Proyek terikat folder butuh File System Access API (Chrome / Edge). Pakai “Proyek baru” saja.",
  "welcome.welcome-page.imported-photos": "{count, plural, other {# foto}} diimpor",
  "welcome.welcome-page.lumen": "LUMEN",
  "welcome.welcome-page.new-project": "Proyek baru",
  "welcome.welcome-page.no-photos-found-in": "Tidak ada foto di folder ini",
  "welcome.welcome-page.open-folder": "Buka folder",
  "welcome.welcome-page.opening-project": "Membuka proyek…",
  "welcome.welcome-page.professional-photo-editing-in":
    "Edit foto profesional, langsung di browser. Fotomu tetap di perangkatmu.",
  "welcome.welcome-page.project-actions": "Tindakan untuk {name}",
  "welcome.welcome-page.project-could-not-be": "Proyek tidak bisa dibuka",
  "welcome.welcome-page.project-name": "Nama proyek",
  "welcome.welcome-page.recent-projects": "Proyek terbaru",
  "welcome.welcome-page.recent-projects-2": "Proyek terbaru",
  "welcome.welcome-page.welcome": "Selamat datang",
  "welcome.welcome-page.your-photos-never-leave": "Fotomu tetap di perangkatmu."
}
