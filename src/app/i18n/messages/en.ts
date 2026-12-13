/**
 * English app-level messages: shell (navbar, banners, status bar), PWA notices, errors, routing, catalog services. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
 */
export const en = {
  "app.app.lights-out-press-l": "Lights out — press L to exit",
  "app.app.opening-workspace": "Opening workspace",
  "app.app.turn-the-lights-back": "Turn the lights back on",
  "app.route-error.body": "Something went wrong while showing it. The rest of the app still works.",
  "app.route-error.chunk-body":
    "The code for this screen could not be downloaded. Check your connection, then reload.",
  "app.route-error.title": "This screen could not be shown",
  "app.router.back-to-projects": "Back to projects",
  "app.router.resume-body":
    "This project lives in a folder on your computer. Your browser needs your permission again before RONA can reopen it.",
  "app.router.resume-button": "Allow access and resume",
  "app.router.resume-title": "Resume project",
  "app.export-crash.title": "The last export did not finish",
  "app.export-crash.note":
    'RONA reloaded during an export (last step: {phase}). In Settings, "Copy diagnostic info" (About) includes what happened, if you want to report it.',
  "app.pwa.offline": "You're offline",
  "app.pwa.offline-note": "Editing keeps working; your photos never needed the network.",
  "app.pwa.offline-ready": "Ready to work offline",
  "app.pwa.offline-ready-note": "RONA is installed on this device and opens without a connection.",
  "app.pwa.online": "Back online",
  "app.pwa.update-available": "A new version of RONA is available",
  "app.pwa.update-note": "Your work is saved. Update now, or it installs when you close this project.",
  "app.pwa.update-now": "Update now",
  "app.pwa.updated": "RONA updated to v{version}",
  "app.error-boundary.edits-saved": "Your edits are saved locally and will be restored.",
  "app.error-boundary.edits-unsaved": "Your latest edits may not have been saved yet.",
  "app.error-boundary.reload-app": "Reload app",
  "app.error-boundary.something-went-wrong": "Something went wrong",
  "app.error-boundary.try-again": "Try again",
  "app.error-boundary.unexpected": "An unexpected error occurred.",
  "catalog.confirm-delete.confirm": "Permanently delete {subject} from disk?",
  "catalog.confirm-delete.description":
    "The original file is erased from your drive along with its RONA sidecars. This cannot be undone.",
  "catalog.batch-undo.synced": "Synced {count, plural, one {# photo} other {# photos}} from {name}",
  "catalog.batch-undo.undone": "Undone, {count, plural, one {# photo} other {# photos}} restored",
  "catalog.confirm-delete.delete-failed": "Delete failed",
  "catalog.remove-undo.removed": "Removed {count, plural, one {# photo} other {# photos}} from the catalog",
  "catalog.remove-undo.restored": "Restored {count, plural, one {# photo} other {# photos}}",
  "catalog.confirm-delete.deleted-from-disk": "Deleted {count, plural, one {# photo} other {# photos}} from disk",
  "catalog.confirm-delete.nothing-was-deleted": "Nothing was deleted",
  "catalog.confirm-delete.some-failed":
    "{count, plural, one {# could not be deleted and stayed in the catalog.} other {# could not be deleted and stayed in the catalog.}}",
  "shell.activity.title": "Activity",
  "shell.activity.hide-details": "Hide details",
  "shell.activity.show-details": "Show details",
  "shell.activity.failed": "{operation} failed",
  "shell.activity.dismiss": "Dismiss",
  "operation.cancelling": "Cancelling…",
  "operation.deleting": "Deleting {count, plural, one {# photo} other {# photos}}…",
  "operation.enhancing": "Enhancing {count, plural, one {# photo} other {# photos}}…",
  "operation.syncing": "Applying sync to {count, plural, one {# photo} other {# photos}}…",
  "operation.detecting-subject": "Detecting subject…",
  "operation.detecting-background": "Detecting background…",
  "shell.project-banners.changes-could-not-be": "Changes could not be saved.",
  "shell.project-banners.read-only-project": "Read-only project.",
  "shell.project-banners.reload": "Reload",
  "shell.project-banners.retry-save": "Retry",
  "shell.project-banners.this-project-was-saved":
    "This project was saved by a newer version of RONA, so it opens read-only and nothing you change will be saved. Update RONA to edit it.",
  "shell.project-banners.update-note":
    "Your work is saved. It installs when you close this project, or reload now.",
  "shell.project-banners.update-ready": "A new version is ready",
  "shell.project-banners.your-edits-are-still":
    "Your edits are still on screen. Keep this tab open and check that the project folder is reachable.",
  "shell.save-status.failed": "Save failed",
  "shell.save-status.ready": "Ready",
  "shell.save-status.saved": "Saved",
  "shell.save-status.saving": "Saving…",
  "shell.status-bar.cancel-operation": "Cancel {operation}",
  "shell.status-bar.selected-count": "{count} selected",
  "shell.status-bar.status-bar": "Status bar",
  "shell.top-navbar.application-mode": "Application mode",
  "shell.top-navbar.before-after": "Before / After",
  "shell.top-navbar.before-after-2": "Before / After (\\)", // NOSONAR: catalogue guards read quoted strings only
  "shell.top-navbar.close-project": "Close project",
  "shell.top-navbar.collapse-sidebar": "Collapse sidebar",
  "shell.top-navbar.expand-sidebar": "Expand sidebar",
  "shell.top-navbar.library": "Library",
  "shell.top-navbar.available-for-folder-bound": "Available for folder-bound projects",
  "shell.top-navbar.project-menu": "Project menu",
  "shell.top-navbar.rename-project": "Rename project…",
  "shell.top-navbar.rename-project-title": "Rename project",
  "shell.top-navbar.project-name": "Project name",
  "shell.top-navbar.rename": "Rename",
  "shell.top-navbar.switch-project": "Switch project",
  "shell.top-navbar.no-other-projects": "No other projects",
  "shell.top-navbar.sidecars-unavailable": "Sidecars unavailable",
  "shell.top-navbar.import-photos": "Import photos…",
  "shell.top-navbar.no-photos-selected": "No photos selected",
  "shell.top-navbar.no-sidecars-written": "No sidecars written",
  "shell.top-navbar.sidecars-written": "Sidecars written for {count, plural, one {# photo} other {# photos}}",
  "shell.top-navbar.write-sidecars-json-xmp": "Write Sidecars (JSON + XMP)"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    app: typeof en
  }
}
