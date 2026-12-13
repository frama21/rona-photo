import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "import.import-dialog.add-photos-to-your": "Tambahkan foto ke katalogmu dari file atau folder.",
  "import.import-dialog.clear-staged-files": "Kosongkan file yang disiapkan",
  "import.import-dialog.could-not-read-some": "Sebagian item yang dijatuhkan tidak bisa dibaca",
  "import.import-dialog.could-not-read-the": "Folder yang dipilih tidak bisa dibaca",
  "import.import-dialog.create-project": "Buat proyek",
  "import.import-dialog.don-t-import-suspected": "Jangan impor yang diduga duplikat",
  "import.import-dialog.don-t-import-suspected.hint": "Foto yang mirip dengan yang sudah ada di project dilewati.",
  "import.import-dialog.drag-drop-photos-or": "Tarik & lepas foto atau folder ke sini",
  "import.import-dialog.drop-photos-or-folders":
    "Tarik foto atau folder ke sini, atau tekan Enter untuk memilih file",
  "import.import-dialog.duplicates-skipped": "{count, plural, other {# foto yang diduga duplikat dilewati}}",
  "import.import-dialog.failed-count": "{count} gagal",
  "import.import-dialog.import": "Impor",
  "import.import-dialog.import-count": "Impor {count} foto",
  "import.import-dialog.import-failed": "Impor gagal",
  "import.import-dialog.imported-photos": "{count, plural, other {# foto}} diimpor",
  "import.import-dialog.importing-progress": "Mengimpor {done} dari {total}…",
  "import.import-dialog.importing-progress-seconds": "Mengimpor {done} dari {total}, sekitar {seconds} dtk lagi",
  "import.import-dialog.importing-progress-minutes": "Mengimpor {done} dari {total}, sekitar {minutes} mnt lagi",
  "import.import-dialog.import-cancelled": "Impor dibatalkan — {count, plural, other {# foto}} tetap tersimpan",
  "import.import-dialog.rebuilding-progress": "Membangun ulang pratinjau {done} dari {total}…",
  "import.import-dialog.prepare-progress": "Menyiapkan foto untuk diedit {done} dari {total}…",
  "import.import-dialog.prepare-detail":
    "Fotomu sudah bisa dilihat. Tahap ini menyiapkan data kualitas penuh supaya foto cepat dibuka dan diedit, dan memperbarui thumbnail-nya.",
  "import.import-dialog.prepare-paused":
    "Dijeda selagi kamu mengedit atau ada proses lain. Lanjut lagi setelah selesai.",
  "import.import-dialog.step-import": "Mengimpor foto",
  "import.import-dialog.step-prepare": "Menyiapkan foto untuk diedit",
  "import.import-dialog.step-rebuild": "Membangun ulang pratinjau",
  "import.import-dialog.import-detail":
    "Membaca tiap foto, pratinjau dan detailnya, lalu mengecek duplikat. Foto muncul di Pustaka begitu siap.",
  "import.import-dialog.import-now": "Sekarang: {name}",
  "import.import-dialog.rebuild-detail":
    "Thumbnail dan pratinjau disimpan di browser ini, bukan di folder proyek, jadi dibangun ulang dari file aslimu.",
  "import.import-dialog.importing": "Mengimpor…",
  "import.import-dialog.include-subfolders": "Sertakan subfolder",
  "import.import-dialog.include-subfolders.hint": "Foto dari folder di dalam folder pilihanmu ikut ditambahkan.",
  "import.import-dialog.no-importable-photos-found": "Tidak ada foto yang bisa diimpor di folder itu",
  "import.import-dialog.no-project-is-open": "Belum ada proyek yang dibuka. Buat satu untuk mulai mengimpor.",
  "import.import-dialog.or": "— atau —",
  "import.import-dialog.project-my-photos-created": 'Proyek "My Photos" dibuat',
  "import.import-dialog.raw-cataloged":
    "{count, plural, other {# file RAW dikatalogkan}} — dekode RAW menyusul di Fase 3",
  "import.import-dialog.read-edits-from-xmp": "Baca edit dari sidecar .xmp / .rona.json",
  "import.import-dialog.read-edits-from-xmp.hint": "Edit yang tersimpan di samping tiap foto dikembalikan.",
  "import.import-dialog.ready": "{count} foto siap diimpor",
  "import.import-dialog.select-folder": "Pilih folder…",
  "import.import-dialog.select-from-computer": "Pilih dari komputer",
  "import.import-dialog.select-from-device": "Pilih dari perangkat",
  "import.import-dialog.supported-jpeg-png-webp":
    "Didukung: JPEG, PNG, WebP, TIFF, HEIC, AVIF, RAW (CR2/CR3, NEF, ARW, RAF, ORF, RW2, DNG…)",
  "import.import-dialog.unsupported-files": "{count, plural, other {# file tidak didukung}}"
}
