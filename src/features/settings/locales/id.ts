import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "settings.section.about": "Tentang",
  "settings.section.appearance": "Tampilan",
  "settings.section.shortcuts": "Pintasan",
  "settings.section.performance": "Performa",
  "settings.section.storage": "Penyimpanan",
  "settings.section.claude-code": "MCP",
  "settings.section.changelog": "Catatan perubahan",
  "settings.changelog.unreleased": "Belum dirilis",
  "settings.changelog.latest": "Terbaru",
  "settings.changelog.group-added": "Ditambah",
  "settings.changelog.group-changed": "Diubah",
  "settings.changelog.group-fixed": "Diperbaiki",
  "settings.changelog.group-security": "Keamanan",
  "settings.changelog.region": "Catatan rilis",
  "settings.changelog.top": "Kembali ke atas",
  "settings.settings-dialog.application-settings-and-preferences": "Pengaturan dan preferensi aplikasi",
  "settings.settings-dialog.settings-sections": "Bagian pengaturan"
}
