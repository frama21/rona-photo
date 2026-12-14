import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "common.export-queue.title-running": "Mengekspor",
  "common.export-queue.title-done": "Hasil ekspor siap",
  "common.export-queue.dismiss": "Tutup dan hapus hasil ekspor yang belum disimpan",
  "common.export-queue.retry-failed": "Coba lagi yang gagal",
  "common.export-queue.share-next": "Bagikan berikutnya ({count} lagi)",
  "common.export-queue.share": "Bagikan",
  "common.export-queue.share-file": "Bagikan {name}",
  "common.export-queue.saved": "Tersimpan",
  "common.export-queue.files": "Foto yang diekspor",
  "common.export-queue.delivered": "{name} dibagikan",
  "common.export-queue.storage-tight":
    "Penyimpanan hampir penuh ({mb} MB terpakai): bagikan foto yang sudah selesai untuk mengosongkan ruang."
}
