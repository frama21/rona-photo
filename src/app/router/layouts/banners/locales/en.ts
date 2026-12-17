/**
 * English messages of `app/router/layouts/banners`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "shell.project-banners.changes-could-not-be": "Changes could not be saved.",
  "shell.project-banners.read-only-project": "Read-only project.",
  "shell.project-banners.reload": "Reload",
  "shell.project-banners.retry-save": "Retry",
  "shell.project-banners.this-project-was-saved":
    "This project was saved by a newer version of RONA, so it opens read-only and nothing you change will be saved. Update RONA to edit it.",
  "shell.project-banners.photos-unreadable":
    "{count, plural, one {# photo of this project could not be read} other {# photos of this project could not be read}} from browser storage, so it opens read-only to protect what is left. Your original files are not touched.",
  "shell.project-banners.update-note":
    "Your work is saved. It installs when you close this project, or reload now.",
  "shell.project-banners.update-ready": "A new version is ready",
  "shell.project-banners.your-edits-are-still":
    "Your edits are still on screen. Keep this tab open and check that the project folder is reachable.",
  "project.changed-outside-title": "Project changed outside {app}",
  "project.changed-outside-note":
    "You have unsaved changes here. Reload to take the other version, or keep yours and save over it.",
  "project.reload": "Reload",
  "project.keep-mine": "Keep mine",
  "catalog.damaged-title": "Shared catalog is damaged",
  "catalog.damaged-note":
    "Marks and collections are read-only until it is restored. The damaged file is kept as a copy, not deleted.",
  "catalog.restore-backup": "Restore from backup",
  "catalog.start-new": "Start a new catalog",
  "catalog.damaged-hide": "Hide for this session"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    app_router_layouts_banners: typeof en
  }
}
