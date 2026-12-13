import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "presets.sync-settings-dialog.copy-develop-settings-from":
    "Salin pengaturan edit dari foto aktif ke foto lain yang dipilih.",
  "presets.sync-settings-dialog.could-not-match-exposures": "Eksposur tidak bisa disamakan",
  "presets.sync-settings-dialog.exposure-matched": "Eksposur disamakan pada {count, plural, other {# foto}}",
  "presets.sync-settings-dialog.match": "Samakan",
  "presets.sync-settings-dialog.match-total-exposures": "Samakan total eksposur",
  "presets.sync-settings-dialog.matching-reads-shutter-aperture":
    "Penyamaan membaca rana, apertur, dan ISO dari EXIF, dan foto-foto ini tidak punya.",
  "presets.sync-settings-dialog.no-active-photo-selected": "Belum ada foto aktif yang dipilih.",
  "presets.sync-settings-dialog.offsets-exposure-so-every":
    "Menggeser eksposur agar setiap foto sama terangnya dengan foto sumber, berdasarkan rana, apertur, dan ISO saat masing-masing diambil.",
  "presets.sync-settings-dialog.panels-applied":
    "{panels, plural, other {# panel}} diterapkan ke {photos, plural, other {# foto}}.",
  "presets.sync-settings-dialog.settings-synchronized": "Pengaturan disamakan",
  "presets.sync-settings-dialog.skipped-no-exif": "{count} dilewati — tidak ada rana/apertur/ISO di EXIF.",
  "presets.sync-settings-dialog.source-photo": "Foto sumber",
  "presets.sync-settings-dialog.sync": "Sinkronkan",
  "presets.sync-settings-dialog.sync-count": "Sinkronkan {count} foto",
  "presets.sync-settings-dialog.sync-settings": "Samakan pengaturan",
  "presets.sync-settings-dialog.targets": "{count} foto dipilih"
}
