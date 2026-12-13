import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "develop.profile.amount": "Kekuatan",
  "develop.profile.hover": "Arahkan kursor ke profil untuk pratinjau",
  "develop.profile.raw-only": "Profil hanya berlaku untuk foto RAW.",
  "develop.lut-panel.none": "Tanpa LUT",
  "develop.lut-panel.import": "Impor",
  "develop.lut-panel.confirm-remove":
    "Hapus {file} dari daftar LUT? Foto yang sudah memakainya tetap seperti sekarang.",
  "presets.presets-panel.all": "Semua",
  "presets.presets-panel.built-in": "Bawaan",
  "presets.presets-panel.capture-the-current-develop":
    "Simpan pengaturan edit saat ini sebagai preset yang bisa dipakai ulang.",
  "presets.presets-panel.confirm-delete": 'Hapus preset "{name}"?',
  "presets.presets-panel.delete-preset": "Hapus preset {name}",
  "presets.presets-panel.e-g-moody-portrait": "mis. Potret Moody",
  "presets.presets-panel.export-presets-to-file": "Ekspor preset ke file",
  "presets.presets-panel.folder": "Folder",
  "presets.presets-panel.hover-preset": "Arahkan kursor ke sebuah preset untuk melihat pratinjau",
  "presets.presets-panel.import-presets-from-file": "Impor preset dari file",
  "presets.presets-panel.included-panels": "Panel yang disertakan",
  "presets.presets-panel.no-user-presets-yet": "Belum ada preset buatan kamu. Klik Simpan untuk membuatnya.",
  "presets.presets-panel.preset-deleted": 'Preset "{name}" dihapus',
  "presets.presets-panel.preset-import-failed": "Impor preset gagal",
  "presets.presets-panel.presets-exported": "{count, plural, other {# preset}} diekspor",
  "presets.presets-panel.presets-imported": "{count, plural, other {# preset}} diimpor dari {format}",
  "presets.presets-panel.save": "Simpan",
  "presets.presets-panel.save-preset": "Simpan preset",
  "presets.presets-panel.user-presets": "Preset buatan kamu",
  "presets.presets-panel.default-folder": "Preset Saya"
}
