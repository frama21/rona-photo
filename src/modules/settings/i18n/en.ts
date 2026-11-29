/**
 * English the settings module's messages. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
 */
export const en = {
  "settings.about-section.storage-folder": "Folder-bound",
  "settings.about-section.storage-opfs": "Browser storage (OPFS)",
  "settings.about-section.database-format": "Database format",
  "settings.about-section.copy-diagnostics": "Copy diagnostic info",
  "settings.about-section.rona-is-a-fully": "RONA is a fully client-side photo editor.",
  "settings.about-section.your-photos-never-leave":
    "Your photos never leave this device — all decoding, editing, and storage happens locally in your browser.",
  "settings.accent.blue": "Blue",
  "settings.accent.ember": "Ember",
  "settings.accent.teal": "Teal",
  "settings.appearance-section.accent-color": "Accent color",
  "settings.appearance-section.dark": "Dark",
  "settings.appearance-section.dark-theme": "Dark theme",
  "settings.appearance-section.light": "Light",
  "settings.appearance-section.light-theme": "Light theme",
  "settings.appearance-section.reduce-motion": "Reduce animations",
  "settings.appearance-section.shortcut-hints": "Show shortcut hints",
  "settings.appearance-section.shortcut-hints-hint": "A short legend of keys under the photos.",
  "settings.appearance-section.reduce-motion-hint":
    "Turns off movement and scaling; fades stay. Also turns off smooth scrolling and screen transitions.",
  "settings.appearance-section.theme": "Theme",
  "settings.appearance-section.tints-selection-rings-the":
    "Tints selection rings, the active sidebar row, and drop targets.",
  "settings.general-section.application": "Application",
  "settings.general-section.no-project-open": "No project open.",
  "settings.general-section.photos": "Photos",
  "settings.general-section.project": "Project",
  "settings.general-section.storage-mode": "Storage mode",
  "settings.performance-section.a-system-notification-for":
    "A system notification for a background export/enhance, when this tab isn't focused.",
  "settings.performance-section.auto-recommended": "Auto (recommended)",
  "settings.performance-section.auto-webgl2": "Auto uses WebGL2 here.",
  "settings.performance-section.auto-webgpu": "Auto uses WebGPU, falling back to WebGL2 on failure.",
  "settings.performance-section.default-export-quality": "Default export quality",
  "settings.performance-section.forced-webgl2": "Forced WebGL2.",
  "settings.performance-section.forced-webgpu": "Forced WebGPU — falls back to WebGL2 if it can't initialise.",
  "settings.performance-section.gpu-rendering": "GPU rendering",
  "settings.performance-section.gpu-rendering-backend": "GPU rendering backend",
  "settings.performance-section.notifications-are-blocked-in": "Notifications are blocked in your browser",
  "settings.performance-section.notify-when-export-finishes": "Notify when export finishes",
  "settings.performance-section.preview-open-project": "Open a project to change its preview resolution.",
  "settings.performance-section.preview-resolution": "Preview resolution",
  "settings.performance-section.preview-saved":
    "Saved with this project. Applies to previews generated from now on — photos already imported keep their existing previews until re-imported.",
  "settings.performance-section.reset-note": "Restores theme, accent, export quality and panel layout.",
  "settings.performance-section.reset-note-project":
    "Restores theme, accent, export quality and panel layout, plus this project's preview resolution.",
  "settings.performance-section.reset-to-defaults": "Reset to defaults",
  "settings.performance-section.settings-reset-to-defaults": "Settings reset to defaults",
  "settings.performance-section.takes-effect-the-next": "Takes effect the next time an image opens in Develop.",
  "settings.performance-section.webgl2": "WebGL2",
  "settings.performance-section.webgpu": "WebGPU",
  "settings.performance-section.webgpu-checking": "Checking WebGPU support…",
  "settings.performance-section.webgpu-no": "WebGPU not available on this device.",
  "settings.performance-section.webgpu-yes": "WebGPU supported on this device.",
  "settings.performance-section.where-the-quality-slider":
    "Where the quality slider starts for new JPEG and WebP exports.",
  "settings.quality.high": "92% — high",
  "settings.quality.maximum": "100% — maximum",
  "settings.quality.recommended": "85% — recommended",
  "settings.quality.smaller": "75% — smaller files",
  "settings.quality.web": "60% — web preview",
  "settings.resolution.1280": "1280 px — fastest",
  "settings.resolution.1920": "1920 px — balanced",
  "settings.resolution.2560": "2560 px — sharper",
  "settings.resolution.3840": "3840 px — 4K displays",
  "settings.section.about": "About",
  "settings.section.appearance": "Appearance",
  "settings.section.shortcuts": "Shortcuts",
  "settings.section.performance": "Performance",
  "settings.section.storage": "Storage",
  "settings.section.claude-code": "MCP",
  "settings.claude-code.allow": "Allow Claude Code to control RONA",
  "settings.claude-code.allow-hint":
    "Claude Code connects to this tab on this computer only. Nothing leaves your device.",
  "settings.claude-code.status": "Status",
  "settings.claude-code.status-off": "Off",
  "settings.claude-code.status-waiting": "Waiting for Claude Code",
  "settings.claude-code.status-connected": "Connected",
  "settings.claude-code.status-another-tab": "Another tab is connected",
  "settings.claude-code.port": "Port",
  "settings.claude-code.port-hint": "Change only if the MCP server uses another port.",
  "settings.claude-code.connect": "Connect an AI agent",
  "settings.claude-code.connect-hint":
    "Works with any MCP client, such as Claude Code, Claude Desktop, Cursor or Codex. Needs Node 24 on this computer.",
  "settings.claude-code.step-config":
    "Add the rona server to your agent's MCP config (Claude Code: `.mcp.json` in your workspace).",
  "settings.claude-code.step-enable": "Turn on the switch above and open a project here.",
  "settings.claude-code.step-ask": "Ask the agent, for example: “{example}”",
  "settings.claude-code.copy-config": "Copy config",
  "settings.claude-code.copy-failed": "Could not copy. Select the text and copy it manually.",
  "settings.claude-code.copied": "Config copied",
  "settings.section.changelog": "Changelog",
  "settings.changelog.unreleased": "Unreleased",
  "settings.changelog.latest": "Latest",
  "settings.storage-section.checking": "Checking…",
  "settings.storage-section.allowed": "Allowed",
  "settings.storage-section.not-allowed": "Not allowed yet",
  "settings.changelog.group-added": "Added",
  "settings.changelog.group-changed": "Changed",
  "settings.changelog.group-fixed": "Fixed",
  "settings.changelog.group-security": "Security",
  "settings.changelog.region": "Release notes",
  "settings.changelog.top": "Back to top",
  "settings.settings-dialog.application-settings-and-preferences": "Application settings and preferences",
  "settings.settings-dialog.settings-sections": "Settings sections",
  "settings.storage-section.persistent-storage": "Persistent storage",
  "settings.storage-section.projects": "Projects",
  "settings.storage-section.storage-backend": "Storage backend",
  "settings.storage-section.without-persistent-storage-the":
    "Without persistent storage the browser may evict project data under storage pressure."
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    settings: typeof en
  }
}
