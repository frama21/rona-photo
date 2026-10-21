/**
 * English the settings module's messages. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
 */
export const en = {
  "settings.about-section.database-format": "Database format",
  "settings.about-section.lumen-is-a-fully": "LUMEN is a fully client-side photo editor.",
  "settings.about-section.your-photos-never-leave":
    "Your photos never leave this device — all decoding, editing, and storage happens locally in your browser.",
  "settings.accent.blue": "Blue",
  "settings.accent.emerald": "Emerald",
  "settings.accent.rose": "Rose",
  "settings.accent.violet": "Violet",
  "settings.appearance-section.accent-color": "Accent color",
  "settings.appearance-section.dark": "Dark",
  "settings.appearance-section.dark-theme": "Dark theme",
  "settings.appearance-section.light": "Light",
  "settings.appearance-section.light-theme": "Light theme",
  "settings.appearance-section.reduce-motion": "Reduce motion",
  "settings.appearance-section.reduce-motion-hint":
    "Turns off animations and smooth scrolling. LUMEN also follows your device's reduced-motion setting.",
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
  "settings.performance-section.reset-to-defaults": "Reset to Defaults",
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
  "settings.section.general": "General",
  "settings.section.performance": "Performance",
  "settings.section.shortcuts": "Shortcuts",
  "settings.section.storage": "Storage",
  "settings.settings-dialog.application-settings-and-preferences": "Application settings and preferences",
  "settings.settings-dialog.settings-sections": "Settings sections",
  "settings.shortcuts-section.lumen-supports-lightroom-style":
    "LUMEN supports Lightroom-style keyboard shortcuts for rating, flagging, and editing.",
  "settings.shortcuts-section.single-key": "Single-key shortcuts",
  "settings.shortcuts-section.single-key-note":
    "Letters and digits such as G, P or 3. Turn off if they trigger by accident (for example with speech input); Ctrl/Cmd shortcuts and arrows stay.",
  "settings.shortcuts-section.view-keyboard-shortcuts": "View Keyboard Shortcuts",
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
