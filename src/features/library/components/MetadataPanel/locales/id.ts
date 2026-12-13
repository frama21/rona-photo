import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "metadata.file-section.from": "Dari",
  "metadata.file-section.source-file-is-missing": "File sumber tidak ditemukan",
  "metadata.info-section.format-hint": "Lintang, bujur dalam derajat desimal.",
  "metadata.info-section.from-camera": "Dari kamera. Menyunting akan menimpanya; mengosongkan memulihkannya.",
  "metadata.info-section.location": "Lokasi",
  "metadata.info-section.location-error": "Masukkan lintang dan bujur, mis. -8.409518, 115.188919",
  "metadata.info-section.manual": "Diatur manual. Kosongkan kolom untuk memulihkan data dari kamera.",
  "metadata.keyword-sets-block.add-keywords-then-save":
    "Tambahkan kata kunci, lalu simpan sebagai set yang bisa dipakai ulang untuk memberi tag sekali klik.",
  "metadata.keyword-sets-block.apply": "Terapkan {keyword}",
  "metadata.keyword-sets-block.apply-all": "Terapkan semua",
  "metadata.keyword-sets-block.confirm-delete": "Hapus set kata kunci “{name}”?",
  "metadata.keyword-sets-block.default-name": "Set {number}",
  "metadata.keyword-sets-block.delete": "Hapus set kata kunci {name}",
  "metadata.keyword-sets-block.delete-set": "Hapus set",
  "metadata.keyword-sets-block.keyword-sets": "Set kata kunci",
  "metadata.keyword-sets-block.keywords-in": "Kata kunci di {name}",
  "metadata.keyword-sets-block.name-prompt": "Beri nama set kata kunci ini:",
  "metadata.keyword-sets-block.save-current-keywords-as": "Simpan kata kunci saat ini sebagai set",
  "metadata.keywords-section.add-keywords": "Tambah kata kunci",
  "metadata.keywords-section.add-keywords-a-b": "Tambah kata kunci (a/b/c untuk hierarki)…",
  "metadata.keywords-section.keyword-suggestions": "Saran kata kunci",
  "metadata.keywords-section.remove": "Hapus kata kunci {keyword}",
  "metadata.metadata-panel.exif": "EXIF",
  "metadata.metadata-panel.hide-metadata-panel": "Sembunyikan panel metadata",
  "metadata.metadata-panel.metadata-panel": "Panel metadata",
  "metadata.metadata-panel.no-image-selected": "Belum ada gambar yang dipilih",
  "metadata.metadata-panel.show-metadata-panel": "Tampilkan panel metadata"
}
