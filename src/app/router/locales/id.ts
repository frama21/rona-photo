import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "app.router.back-to-projects": "Kembali ke daftar proyek",
  "app.router.resume-body":
    "Proyek ini ada di folder di komputermu. Browser perlu izinmu lagi sebelum RONA bisa membukanya kembali.",
  "app.router.resume-button": "Izinkan akses dan lanjutkan",
  "app.router.resume-title": "Lanjutkan proyek",
  "shell.save-status.failed": "Gagal menyimpan",
  "shell.save-status.ready": "Siap",
  "shell.save-status.saved": "Tersimpan",
  "shell.save-status.saving": "Menyimpan…",
  "shell.status-bar.cancel-operation": "Batalkan {operation}",
  "shell.status-bar.status-bar": "Bilah status"
}
