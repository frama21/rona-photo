/** English for the suite-workflow module's messages (keys never renamed, ADR-0007). */
export const en = {
  "suite.workflow-dialog.title": "Suite workflow",
  "suite.workflow-dialog.intro":
    "Three apps, one project folder. Ratings, labels, flags and collections travel with the folder.",
  "suite.workflow-dialog.nata-title": "NATA — Sort",
  "suite.workflow-dialog.nata-text":
    "Open the shoot folder and sort photos and videos into folders; rate, label and flag them.",
  "suite.workflow-dialog.rona-title": "RONA — Edit",
  "suite.workflow-dialog.rona-text":
    "Open the same folder; every photo and NATA's folders are already there. Edit and export next to the originals.",
  "suite.workflow-dialog.kala-title": "KALA — Video",
  "suite.workflow-dialog.kala-text":
    "Open the same folder; folders become bins with their marks. Build the timeline and export.",
  "suite.workflow-dialog.claude-title": "Claude Code (optional)",
  "suite.workflow-dialog.claude-text":
    "Let Claude sort, edit and export through Settings > Claude Code on a computer.",
  "suite.workflow-dialog.you-are-here": "You are here",
  "suite.workflow-dialog.close": "Close"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    "suite-workflow": typeof en
  }
}
