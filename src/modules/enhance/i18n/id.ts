import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "ai.enhancement-dialog.add-model": "Tambahkan {model}.onnx ke /models/ untuk mengaktifkan enhancement ini.",
  "ai.enhancement-dialog.ai-denoise": "Pengurang Noise AI",
  "ai.enhancement-dialog.ai-model-not-installed": "Model AI belum terpasang",
  "ai.enhancement-dialog.ai-super-resolution": "Resolusi Super AI",
  "ai.enhancement-dialog.applied-to-the-raw":
    "Diterapkan ke piksel RAW; edit yang sudah ada tetap dipertahankan di atasnya.",
  "ai.enhancement-dialog.bake-one-ai-enhancement":
    "Terapkan satu peningkatan AI secara permanen. Hasilnya disimpan sebagai .DNG sebaik mungkin.",
  "ai.enhancement-dialog.denoise-strength": "Kekuatan denoise",
  "ai.enhancement-dialog.duplicate": "Duplikat",
  "ai.enhancement-dialog.duplicate-many": "Menyimpan foto asli dan menambahkan salinan yang ditingkatkan.",
  "ai.enhancement-dialog.duplicate-one": "Menyimpan foto asli dan menambahkan satu salinan yang ditingkatkan.",
  "ai.enhancement-dialog.enhancement": "Peningkatan",
  "ai.enhancement-dialog.enhancement-cancelled": "Enhancement dibatalkan",
  "ai.enhancement-dialog.enhancement-failed": "Enhancement gagal",
  "ai.enhancement-dialog.output": "Hasil",
  "ai.enhancement-dialog.replace": "Ganti",
  "ai.enhancement-dialog.replace-many": "Menimpa foto-foto ini dengan versi yang ditingkatkan.",
  "ai.enhancement-dialog.replace-one": "Menimpa foto ini dengan versi yang ditingkatkan.",
  "ai.enhancement-dialog.run": "Tingkatkan",
  "ai.enhancement-dialog.run-many": "Tingkatkan {count}",
  "ai.enhancement-dialog.select-an-enhancement-to": "Pilih satu enhancement untuk mengaturnya.",
  "ai.enhancement-dialog.skipped": "{count} file non-RAW dilewati",
  "ai.enhancement-dialog.strength": "Kekuatan",
  "ai.enhancement-dialog.this-device-may-take":
    "Perangkat ini mungkin butuh beberapa menit per foto. Kamu tetap bisa bekerja — progres dan tombol Batal ada di bilah status."
}
