import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "history.history-panel.hover-state": "Arahkan kursor ke sebuah langkah untuk melihat pratinjau",
  "history.history-panel.import": "Impor",
  "history.history-panel.no-image-open-in": "Belum ada gambar yang dibuka di Edit.",
  "history.snapshots-list.confirm-delete": 'Hapus snapshot "{name}"?',
  "history.snapshots-list.delete": "Hapus snapshot {name}",
  "history.snapshots-list.e-g-before-b": "mis. Sebelum konversi H&P",
  "history.snapshots-list.new-snapshot": "Snapshot baru",
  "history.snapshots-list.hover-snapshot": "Arahkan kursor ke sebuah snapshot untuk melihat pratinjau",
  "history.snapshots-list.no-snapshots-yet": "Belum ada snapshot.",
  "history.snapshots-list.restore": "Pulihkan snapshot {name}",
  "history.snapshots-list.save-the-current-edit": "Simpan kondisi edit saat ini sebagai snapshot bernama."
}
