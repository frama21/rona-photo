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
  "import.import-dialog.folder-not-writable": "Folder proyek tidak bisa ditulisi",
  "import.import-dialog.import": "Impor",
  "import.import-dialog.import-count": "Impor {count} foto",
  "import.import-dialog.import-failed": "Impor gagal",
  "import.import-dialog.imported-photos": "{count, plural, other {# foto}} diimpor",
  "import.import-dialog.import-cancelled": "Impor dibatalkan — {count, plural, other {# foto}} tetap tersimpan",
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
    "Didukung: JPEG, PNG, WebP, TIFF, HEIC, AVIF, JPEG XL, JPEG 2000, RAW (CR2/CR3, NEF, ARW, RAF, ORF, RW2, DNG…)",
  "import.import-dialog.unsupported-files": "{count, plural, other {# file tidak didukung}}"
}
