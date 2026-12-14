import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "library.filters-section.reset-filters": "Atur ulang filter",
  "library.library-page.photo-library": "Pustaka foto",
  "library.reorder.bottom": "Pindah ke paling bawah",
  "library.reorder.down": "Turun satu",
  "library.reorder.moved": "{name} dipindah ke posisi {position} dari {total}",
  "library.reorder.top": "Pindah ke paling atas",
  "library.reorder.up": "Naik satu",
  "library.smart-builtin.picks": "Pilihan",
  "library.smart-builtin.four-plus-stars": "Bintang 4+",
  "library.smart-builtin.high-iso": "ISO tinggi (3200+)",
  "library.smart-builtin.edited": "Sudah diedit",
  "library.selection-bar.copy-edit": "Salin edit",
  "library.selection-bar.paste-edit": "Tempel edit",
  "library.selection-bar.edit-copied": "Suntingan disalin",
  "library.selection-bar.edit-pasted": "Suntingan ditempel, {count, plural, other {# foto}}",
  "library.selection-bar.remove": "Keluarkan",
  "library.selection-bar.confirm-remove-description":
    "File tetap ada di drive-mu. Hanya entri katalognya yang dikeluarkan.",
  "library.smart-rules.field-israw": "Adalah RAW",
  "library.smart-rules.field-keyword": "Kata kunci",
  "library.smart-rules.field-processed": "Sudah diedit",
  "library.smart-rules.op-contains": "mengandung",
  "library.smart-rules.op-eq": "adalah",
  "library.smart-rules.op-gt": ">",
  "library.smart-rules.op-gte": "≥",
  "library.smart-rules.op-lt": "<",
  "library.smart-rules.op-lte": "≤",
  "library.smart-rules.op-neq": "bukan",
  "common.file-name": "Nama file",
  "common.preview-unavailable": "Pratinjau tidak tersedia"
}
