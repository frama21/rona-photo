import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "suite.workflow-dialog.title": "Alur kerja suite",
  "suite.workflow-dialog.intro":
    "Tiga app, satu folder project. Rating, label, penanda, dan koleksi ikut bersama folder.",
  "suite.workflow-dialog.nata-title": "NATA — Sort",
  "suite.workflow-dialog.nata-text":
    "Buka folder pemotretan, sortir foto dan video ke folder; beri rating, label, dan penanda.",
  "suite.workflow-dialog.rona-title": "RONA — Edit",
  "suite.workflow-dialog.rona-text":
    "Buka folder yang sama; semua foto dan folder NATA sudah ada. Edit lalu ekspor di samping aslinya.",
  "suite.workflow-dialog.kala-title": "KALA — Video",
  "suite.workflow-dialog.kala-text":
    "Buka folder yang sama; folder menjadi bin beserta tandanya. Susun timeline lalu ekspor.",
  "suite.workflow-dialog.claude-title": "AI agent (opsional)",
  "suite.workflow-dialog.claude-text":
    "Biarkan AI agent menyortir, mengedit, dan mengekspor lewat Pengaturan > MCP di komputer.",
  "suite.workflow-dialog.you-are-here": "Kamu di sini",
  "suite.workflow-dialog.coming-soon": "Segera hadir",
  "suite.workflow-dialog.close": "Tutup"
}
