/**
 * "Copy diagnostics" (SRS-FTR-040/041, TC-134): a local, user-initiated text bundle for bug reports. Never sent by the
 * app — `DiagnosticsDialog` shows it for review and copies only on an explicit click. Every field is an allowed one
 * (app version/commit, browser/platform, GPU backend, cross-origin isolation, storage estimate, locale, the
 * preferences that differ from default, and the last few *sanitised* error messages); nothing here is a file name,
 * path, photo or metadata value.
 */
import { APP_COMMIT, APP_VERSION } from "@/app/config/app.config"
import { DEFAULT_PREFERENCES, useAppStore } from "@/app/stores"
import { detectWebGPU } from "@/core/render/services/webgpu-support.service"
import { getLocale } from "@/shared/i18n"
import { recentErrors } from "@/shared/services/error-log.service"

interface DiagnosticsBundle {
  appVersion: string
  appCommit: string
  userAgent: string
  platform: string
  gpuBackendPreference: string
  webgpuSupported: boolean
  crossOriginIsolated: boolean
  storage: { usageMB: number | null; quotaMB: number | null; persisted: boolean | null }
  locale: string
  /**
   * Preference names that differ from the shipped default (e.g. "singleKeyShortcuts", "gpuBackend") — no values that
   * could be free text (shortcut bindings, open panels) are listed, only which ones changed.
   */
  nonDefaultPreferences: string[]
  /** Most recent first, sanitised (§ sanitiseForDiagnostics). */
  recentErrors: string[]
}

/**
 * Best-effort redaction of anything that could be a file name, path or other free-text value a user typed (a project
 * name in an error, a keyword). This is a heuristic, not a guarantee — order matters: paths and known photo/sidecar
 * extensions first (most specific), then any remaining quoted text (covers project/collection names, keywords, etc).
 * @param text - The text to clean.
 * @returns The redacted text.
 */
export function sanitiseForDiagnostics(text: string): string {
  const PATH = /[^\s"'`]*[/\\][^\s"'`]*/g
  const FILENAME =
    /\b[\w-]+\.(?:jpe?g|png|gif|webp|tiff?|heic|heif|avif|raw|cr2|cr3|nef|arw|raf|orf|rw2|dng|xmp|json|onnx|wasm|lumen)\b/gi
  const QUOTED = /["'`][^"'`\n]{1,200}["'`]/g
  return text.replace(PATH, "[path]").replace(FILENAME, "[file]").replace(QUOTED, "[value]")
}

/**
 * Preference keys whose current value differs from the shipped default (names only, never their value).
 * @param ui - The UI preferences.
 * @returns The changed preference names.
 */
function nonDefaultPreferenceNames(ui: Record<string, unknown>): string[] {
  return (Object.keys(DEFAULT_PREFERENCES) as Array<keyof typeof DEFAULT_PREFERENCES>)
    .filter(key => JSON.stringify(ui[key]) !== JSON.stringify(DEFAULT_PREFERENCES[key]))
    .map(String)
}

/**
 * Collects the allow-listed diagnostics: version, browser, GPU backend, storage estimate, changed preferences and recent (redacted) errors.
 * @returns The diagnostics bundle.
 */
export async function buildDiagnostics(): Promise<DiagnosticsBundle> {
  const ui = useAppStore.getState().ui
  const estimate =
    typeof navigator !== "undefined" && navigator.storage?.estimate ? await navigator.storage.estimate() : {}
  const persisted =
    typeof navigator !== "undefined" && navigator.storage?.persisted ? await navigator.storage.persisted() : null

  return {
    appVersion: APP_VERSION,
    appCommit: APP_COMMIT,
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
    // `navigator.platform` is deprecated; User-Agent Client Hints only exist in Chromium, the user agent covers the rest.
    platform:
      (typeof navigator !== "undefined" &&
        (navigator as Navigator & { userAgentData?: { platform: string } }).userAgentData?.platform) ||
      "unknown",
    gpuBackendPreference: ui.gpuBackend,
    webgpuSupported: await detectWebGPU(),
    crossOriginIsolated: typeof crossOriginIsolated !== "undefined" && crossOriginIsolated,
    storage: {
      usageMB: estimate.usage != null ? Math.round((estimate.usage / 1024 / 1024) * 10) / 10 : null,
      quotaMB: estimate.quota != null ? Math.round(estimate.quota / 1024 / 1024) : null,
      persisted
    },
    locale: getLocale(),
    nonDefaultPreferences: nonDefaultPreferenceNames(ui as unknown as Record<string, unknown>),
    recentErrors: recentErrors().map(sanitiseForDiagnostics)
  }
}

/**
 * Plain-text rendering, the form actually copied to the clipboard.
 * @param b - The diagnostics bundle.
 * @returns The text to copy.
 */
export function formatDiagnostics(b: DiagnosticsBundle): string {
  const lines = [
    `LUMEN ${b.appVersion} (${b.appCommit})`,
    `User agent: ${b.userAgent}`,
    `Platform: ${b.platform}`,
    `GPU backend preference: ${b.gpuBackendPreference} · WebGPU available: ${b.webgpuSupported}`,
    `Cross-origin isolated: ${b.crossOriginIsolated}`,
    `Storage: ${b.storage.usageMB ?? "?"} MB / ${b.storage.quotaMB ?? "?"} MB, persisted: ${b.storage.persisted ?? "unknown"}`,
    `Locale: ${b.locale}`,
    `Non-default preferences: ${b.nonDefaultPreferences.length ? b.nonDefaultPreferences.join(", ") : "none"}`
  ]
  if (b.recentErrors.length > 0) {
    lines.push("Recent errors:")
    for (const e of b.recentErrors) lines.push(`  - ${e}`)
  }
  return lines.join("\n")
}
