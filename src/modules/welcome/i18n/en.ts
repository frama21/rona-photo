/**
 * English the welcome module's messages. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
 */
export const en = {
  "welcome.welcome-page.about": "About",
  "welcome.welcome-page.confirm-delete": 'Delete project "{name}"? This cannot be undone.',
  "welcome.welcome-page.could-not-open-project": "Could not open project folder",
  "welcome.welcome-page.delete-project": "Delete Project",
  "welcome.welcome-page.deleted-project": 'Deleted "{name}"',
  "welcome.welcome-page.failed-to-delete-project": "Failed to delete project",
  "welcome.welcome-page.failed-to-open-project": "Failed to open project",
  "welcome.welcome-page.files-failed":
    "{count, plural, one {# file failed to import} other {# files failed to import}}",
  "welcome.welcome-page.folder-bound-projects-need":
    "Folder-bound projects need the File System Access API (Chrome / Edge). Use “New Project” instead.",
  "welcome.welcome-page.imported-photos": "Imported {count, plural, one {# photo} other {# photos}}",
  "welcome.welcome-page.lumen": "LUMEN",
  "welcome.welcome-page.new-project": "New project",
  "welcome.welcome-page.no-photos-found-in": "No photos found in this folder",
  "welcome.welcome-page.open-folder": "Open folder",
  "welcome.welcome-page.opening-project": "Opening project…",
  "welcome.welcome-page.professional-photo-editing-in":
    "Professional photo editing. In your browser. Nothing leaves your device.",
  "welcome.welcome-page.project-actions": "Actions for {name}",
  "welcome.welcome-page.project-could-not-be": "Project could not be opened",
  "welcome.welcome-page.project-name": "Project name",
  "welcome.welcome-page.recent-projects": "Recent projects",
  "welcome.welcome-page.recent-projects-2": "Recent Projects",
  "welcome.welcome-page.welcome": "Welcome",
  "welcome.welcome-page.your-photos-never-leave": "Your photos never leave this device."
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    welcome: typeof en
  }
}
