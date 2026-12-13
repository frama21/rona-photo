import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "metadata.photo-info.camera-exposure": "Kamera & eksposur",
  "metadata.photo-info.description": "Deskripsi",
  "metadata.photo-info.imported": "Diimpor",
  "metadata.photo-info.from": "Dari",
  "metadata.photo-info.path": "Lokasi file",
  "metadata.photo-info.type": "Jenis"
}
