/**
 * English messages of `settings/components/sections`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "settings.about-section.storage-folder": "Folder-bound",
  "settings.about-section.storage-opfs": "Browser storage (OPFS)",
  "settings.about-section.database-format": "Database format",
  "settings.about-section.install": "Install RONA",
  "settings.about-section.install-hint":
    "Use your browser's install option, usually in the address bar or the menu. Not every browser offers one.",
  "settings.about-section.copy-diagnostics": "Copy diagnostic info",
  "settings.about-section.rona-is-a-fully": "RONA is a fully client-side photo editor.",
  "settings.about-section.your-photos-never-leave":
    "Your photos never leave this device — all decoding, editing, and storage happens locally in your browser.",
  "settings.accent.blue": "Blue",
  "settings.accent.ember": "Ember",
  "settings.accent.teal": "Teal",
  "settings.appearance-section.accent-color": "Accent color",
  "settings.appearance-section.dark": "Dark",
  "settings.appearance-section.light": "Light",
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
  "settings.mcp.allow": "Allow AI agents to control RONA",
  "settings.mcp.allow-hint":
    "The AI agent connects to this tab on this computer only. Nothing leaves your device.",
  "settings.mcp.status": "Status",
  "settings.mcp.status-off": "Off",
  "settings.mcp.status-waiting": "Waiting for an AI agent",
  "settings.mcp.status-connected": "Connected",
  "settings.mcp.status-another-tab": "Another tab is connected",
  "settings.mcp.port": "Port",
  "settings.mcp.port-hint": "Change only if the MCP server uses another port.",
  "settings.mcp.connect": "Connect an AI agent",
  "settings.mcp.connect-hint": "Works with any AI agent that supports MCP. Needs Node 24 on this computer.",
  "settings.mcp.step-config": "Add the rona server to your AI agent's MCP config.",
  "settings.mcp.step-enable": "Turn on the switch above and open a project here.",
  "settings.mcp.step-ask": "Ask the agent, for example: “{example}”",
  "settings.mcp.copy-failed": "Could not copy. Select the text and copy it manually.",
  "settings.mcp.copied": "Config copied",
  "settings.mcp.copy-config-for": "Copy config for {agent}",
  "settings.mcp.agents-hint": "Where to put it depends on your agent. Pick yours and copy its config:",
  "settings.mcp.agent-claude-code":
    "Save it as `.mcp.json` in the folder where you start Claude Code, then run `/mcp` to check that rona is connected.",
  "settings.mcp.agent-claude-desktop":
    "Open Settings > Developer > Edit Config, add the rona entry under `mcpServers`, then restart Claude Desktop.",
  "settings.mcp.agent-cursor":
    "Add it to `~/.cursor/mcp.json` (every project) or `.cursor/mcp.json` (one project), then turn rona on in Cursor's MCP settings.",
  "settings.mcp.agent-windsurf":
    "Add it to `~/.codeium/windsurf/mcp_config.json`, then refresh the MCP servers in Cascade.",
  "settings.mcp.agent-gemini-cli":
    "Add the `mcpServers` part to `~/.gemini/settings.json` (or `.gemini/settings.json` in a project), then run `/mcp` to check.",
  "settings.mcp.agent-vscode":
    "Save it as `.vscode/mcp.json` in your workspace, start the server from that file, then use agent mode in Chat.",
  "settings.mcp.agent-codex":
    "Add it to `~/.codex/config.toml`, then run `/mcp` in Codex to check that rona is listed.",
  "settings.storage-section.checking": "Checking…",
  "settings.storage-section.allowed": "Allowed",
  "settings.storage-section.not-allowed": "Not allowed yet",
  "settings.storage-section.request-persistent": "Request persistent storage",
  "settings.storage-section.persistent-granted": "Persistent storage granted",
  "settings.storage-section.persistent-denied": "The browser did not grant persistent storage.",
  "settings.storage-section.sidecar-hint": "Folder-bound projects only. Open a folder to write sidecars.",
  "settings.developer.title": "Developer",
  "settings.developer.hint": "Seed synthetic DEMO_* photos for the 10k stress test (dev builds only).",
  "settings.developer.count-label": "Number of demo photos to seed",
  "settings.developer.seed": "Seed demo catalog",
  "settings.developer.seeding": "Seeding…",
  "settings.developer.remove": "Remove demo photos",
  "settings.developer.open-project": "Open a project to seed demo photos.",
  "settings.developer.count-invalid": "Enter a photo count of at least 1",
  "settings.developer.seeding-progress": "Seeding {count} demo photos…",
  "settings.developer.seeded": "Seeded {count} demo photos",
  "settings.developer.seed-failed": "Demo seeding failed",
  "settings.developer.none-found": "No demo photos found",
  "settings.developer.removed": "Removed {count} demo photos",
  "settings.storage-section.persistent-storage": "Persistent storage",
  "settings.storage-section.projects": "Projects",
  "settings.storage-section.storage-backend": "Storage backend",
  "settings.storage-section.without-persistent-storage-the":
    "Without persistent storage the browser may evict project data under storage pressure.",
  "common.version": "Version",
  "language.description": "Applies immediately; no reload.",
  "language.label": "Language"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    settings_sections: typeof en
  }
}
