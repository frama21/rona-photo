import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "ai.enhance-panel.denoise-desc": "Membersihkan noise, detail tetap terjaga",
  "ai.enhance-panel.superres-desc": "Memperbesar foto dengan detail lebih banyak",
  "ai.enhance-panel.model-missing": "Model belum terpasang",
  "ai.enhance-panel.raw-only-title": "Khusus foto RAW",
  "ai.enhance-panel.raw-only":
    "Pengurang noise dan resolusi super AI butuh data sensor yang hanya ada di file RAW. buka foto RAW untuk memakainya.",
  "ai.enhance-panel.pick": "Pilih salah satu peningkatan di atas",
  "ai.enhance-panel.save-as": "Simpan sebagai",
  "ai.enhance-panel.new-copy": "Salinan baru",
  "ai.enhance-panel.replace-original": "Ganti asli",
  "ai.enhance-panel.run-denoise": "Kurangi noise",
  "ai.enhance-panel.run-superres": "Perbesar {scale}×",
  "ai.enhance-panel.running": "Sedang diproses… lihat progresnya di atas"
}
