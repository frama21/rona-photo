import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "shortcuts.shortcuts-help-dialog.conflict": "“{action}” tidak bisa memakai tombol itu: sudah dipakai “{other}”.",
  "shortcuts.shortcuts-help-dialog.custom": "(kustom)",
  "shortcuts.shortcuts-help-dialog.single-key": "Pintasan satu tombol",
  "shortcuts.shortcuts-help-dialog.single-key-note":
    "Huruf dan angka seperti G, P, atau 3. Matikan jika sering terpicu tak sengaja (misalnya lewat input suara); pintasan Ctrl/Cmd dan tombol panah tetap aktif.",
  "shortcuts.shortcuts-help-dialog.or": "atau",
  "shortcuts.shortcuts-help-dialog.press-keys-esc": "Tekan tombol… (Esc)",
  "shortcuts.shortcuts-help-dialog.rebind": "Ubah pintasan {action}",
  "shortcuts.shortcuts-help-dialog.reset-shortcuts-to-defaults": "Kembalikan pintasan ke bawaan",
  "shortcuts.group.editing": "Penyuntingan",
  "shortcuts.group.flags": "Tanda",
  "shortcuts.group.rating": "Rating",
  "shortcuts.group.tools": "Alat",
  "shortcuts.group.views": "Tampilan"
}
