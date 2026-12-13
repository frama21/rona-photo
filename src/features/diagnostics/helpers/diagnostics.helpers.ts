/**
 * "Copy diagnostics" (SRS-FTR-040/041, TC-134): a local, user-initiated text bundle for bug reports. Never sent by the
 * app — `DiagnosticsDialog` shows it for review and copies only on an explicit click. Every field is an allowed one
 * (app version/commit, browser/platform, GPU backend and renderer, CPU cores, memory, cross-origin isolation, storage estimate, locale, the
 * preferences that differ from default, and the last few *sanitised* error messages); nothing here is a file name,
 * path, photo or metadata value.
 */

import { APP_COMMIT, APP_VERSION } from "@/app/config/app.config"
import { DEFAULT_PREFERENCES, useAppStore } from "@/app/stores"
import { detectWebGPU } from "@/core/render/services/webgpu-support.service"
import { gpuInfo } from "@/core/render/helpers/gpu-info.helpers"
import { getLocale } from "@/shared/i18n"
import { recentErrors } from "@/shared/services/error-log.service"
import { formatExportTraces, recentExportTraces } from "@/shared/services/export-trace.service"
import { stageTimingSummary } from "@/core/helpers/stage-timing.helpers"
import type { DiagnosticsBundle } from "@/features/diagnostics/types/diagnostics.types"
import { REDACTED_EXTENSIONS } from "@/features/diagnostics/constants/diagnostics.constants"

/**
 * Best-effort redaction of anything that could be a file name, path or other free-text value a user typed (a project
 * name in an error, a keyword). This is a heuristic, not a guarantee — order matters: paths and known photo/sidecar
 * extensions first (most specific), then any remaining quoted text (covers project/collection names, keywords, etc).
 * @param text - The text to clean.
 * @returns The redacted text.
 */
export function sanitiseForDiagnostics(text: string): string {
  // A path is any whitespace/quote-delimited token holding a slash (matched per token: no backtracking).
  const TOKEN = /[^\s"'`]+/g
  const FILENAME = new RegExp(String.raw`\b[\w-]+\.(?:${REDACTED_EXTENSIONS.join("|")})\b`, "gi")
  const QUOTED = /["'`][^"'`\n]{1,200}["'`]/g
  return text
    .replace(TOKEN, token => (/[/\\]/.test(token) ? "[path]" : token))
    .replace(FILENAME, "[file]")
    .replace(QUOTED, "[value]")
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

  const gpu = gpuInfo()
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
    gpuRenderer: gpu.renderer,
    softwareGL: gpu.softwareGL,
    hardwareConcurrency: typeof navigator !== "undefined" ? (navigator.hardwareConcurrency ?? null) : null,
    deviceMemoryGB:
      typeof navigator !== "undefined" ? ((navigator as { deviceMemory?: number }).deviceMemory ?? null) : null,
    crossOriginIsolated: typeof crossOriginIsolated !== "undefined" && crossOriginIsolated,
    storage: {
      usageMB: estimate.usage != null ? Math.round((estimate.usage / 1024 / 1024) * 10) / 10 : null,
      quotaMB: estimate.quota != null ? Math.round(estimate.quota / 1024 / 1024) : null,
      persisted
    },
    locale: getLocale(),
    nonDefaultPreferences: nonDefaultPreferenceNames(ui as unknown as Record<string, unknown>),
    recentErrors: recentErrors().map(sanitiseForDiagnostics),
    exportTraces: formatExportTraces(recentExportTraces()).map(sanitiseForDiagnostics),
    importTimings: stageTimingSummary()
  }
}

/**
 * Plain-text rendering, the form actually copied to the clipboard.
 * @param b - The diagnostics bundle.
 * @returns The text to copy.
 */
export function formatDiagnostics(b: DiagnosticsBundle): string {
  const lines = [
    `RONA ${b.appVersion} (${b.appCommit})`,
    `User agent: ${b.userAgent}`,
    `Platform: ${b.platform}`,
    `GPU backend preference: ${b.gpuBackendPreference} · WebGPU available: ${b.webgpuSupported}`,
    `GPU: ${b.gpuRenderer}${b.softwareGL ? " (software rendering: timings are not hardware numbers)" : ""}`,
    `CPU cores: ${b.hardwareConcurrency ?? "?"} · Memory: ${b.deviceMemoryGB ?? "?"} GB`,
    `Cross-origin isolated: ${b.crossOriginIsolated}`,
    `Storage: ${b.storage.usageMB ?? "?"} MB / ${b.storage.quotaMB ?? "?"} MB, persisted: ${b.storage.persisted ?? "unknown"}`,
    `Locale: ${b.locale}`,
    `Non-default preferences: ${b.nonDefaultPreferences.length ? b.nonDefaultPreferences.join(", ") : "none"}`
  ]
  if (b.recentErrors.length > 0) {
    lines.push("Recent errors:")
    for (const e of b.recentErrors) lines.push(`  - ${e}`)
  }
  if (b.exportTraces.length > 0) lines.push("Export traces:", ...b.exportTraces)
  if (b.importTimings.length > 0)
    lines.push("Import timings (this session):", ...b.importTimings.map(l => `  ${l}`))
  return lines.join("\n")
}
