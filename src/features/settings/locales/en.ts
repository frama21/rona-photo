/**
 * English messages of `settings`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "settings.section.about": "About",
  "settings.section.appearance": "Appearance",
  "settings.section.shortcuts": "Shortcuts",
  "settings.section.performance": "Performance",
  "settings.section.storage": "Storage",
  "settings.section.claude-code": "MCP",
  "settings.section.changelog": "Changelog",
  "settings.changelog.unreleased": "Unreleased",
  "settings.changelog.latest": "Latest",
  "settings.changelog.group-added": "Added",
  "settings.changelog.group-changed": "Changed",
  "settings.changelog.group-fixed": "Fixed",
  "settings.changelog.group-security": "Security",
  "settings.changelog.region": "Release notes",
  "settings.changelog.top": "Back to top",
  "settings.settings-dialog.application-settings-and-preferences": "Application settings and preferences",
  "settings.settings-dialog.settings-sections": "Settings sections"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    settings: typeof en
  }
}
