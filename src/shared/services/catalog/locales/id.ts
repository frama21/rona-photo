import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "catalog.confirm-delete.confirm": "Hapus permanen {subject} dari disk?",
  "catalog.confirm-delete.description":
    "File asli dihapus dari drive-mu beserta sidecar RONA-nya. Ini tidak bisa dibatalkan.",
  "catalog.batch-undo.undone": "Dibatalkan, {count} foto dikembalikan",
  "catalog.confirm-delete.delete-failed": "Gagal menghapus",
  "catalog.remove-undo.removed": "{count, plural, other {# foto}} dihapus dari katalog",
  "catalog.remove-undo.restored": "{count, plural, other {# foto}} dipulihkan",
  "catalog.confirm-delete.deleted-from-disk": "{count, plural, other {# foto}} dihapus dari disk",
  "catalog.confirm-delete.nothing-was-deleted": "Tidak ada yang dihapus",
  "catalog.confirm-delete.some-failed": "{count, plural, other {# foto gagal dihapus dan tetap ada di katalog.}}",
  "operation.deleting": "Menghapus {count, plural, other {# foto}}…",
  "import.import-dialog.importing-progress": "Mengimpor {done} dari {total}…",
  "import.import-dialog.importing-progress-seconds": "Mengimpor {done} dari {total}, sekitar {seconds} dtk lagi",
  "import.import-dialog.importing-progress-minutes": "Mengimpor {done} dari {total}, sekitar {minutes} mnt lagi",
  "import.import-dialog.rebuilding-progress": "Membangun ulang pratinjau {done} dari {total}…",
  "import.import-dialog.step-import": "Mengimpor foto",
  "import.import-dialog.step-prepare": "Menyiapkan foto untuk diedit",
  "import.import-dialog.step-rebuild": "Membangun ulang pratinjau",
  "import.import-dialog.import-detail":
    "Membaca tiap foto, pratinjau dan detailnya, lalu mengecek duplikat. Foto muncul di Pustaka begitu siap.",
  "import.import-dialog.import-now": "Sekarang: {name}",
  "import.import-dialog.rebuild-detail":
    "Thumbnail dan pratinjau disimpan di browser ini, bukan di folder proyek, jadi dibangun ulang dari file aslimu.",
  "catalog.limit-toast": "{count, plural, other {# file tidak diimpor}} (batas {limit})",
  "catalog.recovered-toast": "Katalog dipulihkan",
  "catalog.fresh-toast": "Katalog baru dimulai",
  "catalog.recover-failed-toast": "Katalog tidak bisa dipulihkan.",
  "project.updated-outside-toast": "Project diperbarui di luar {app}"
}
