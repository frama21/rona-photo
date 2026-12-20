import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "catalog.batch-undo.synced": "{count} foto disamakan dari {name}",
  "library.reorder.in-collection": "Urutan dalam koleksi",
  "metadata.color-label.blue": "Biru",
  "metadata.color-label.custom": "Kustom",
  "metadata.color-label.green": "Hijau",
  "metadata.color-label.none": "Tanpa",
  "metadata.color-label.purple": "Ungu",
  "metadata.color-label.red": "Merah",
  "metadata.color-label.yellow": "Kuning",
  "metadata.photo-menu-items.add-to-collection": "Tambahkan ke koleksi",
  "metadata.photo-menu-items.delete-from-disk": "Hapus dari disk…",
  "metadata.photo-menu-items.edit-in-develop": "Buka di Edit",
  "metadata.photo-menu-items.enhancement": "Peningkatan",
  "metadata.photo-menu-items.enhancement-count": "Peningkatan ({count})",
  "metadata.photo-menu-items.no-collections": "Belum ada koleksi",
  "metadata.photo-menu-items.no-rating": "Tanpa rating",
  "metadata.photo-menu-items.raw-only": "Hanya RAW",
  "metadata.photo-menu-items.remove-from-catalog": "Keluarkan dari katalog",
  "metadata.photo-menu-items.subject-many": "{count} foto",
  "metadata.photo-menu-items.subject-one": "“{name}”",
  "metadata.photo-menu-items.sync-settings-from-active": "Samakan pengaturan dari foto aktif"
}
